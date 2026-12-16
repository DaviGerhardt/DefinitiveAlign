// DefinitiveAlign - by revmpt
// Lado do Premiere (ExtendScript, ES3): mexe no Anchor Point e alinha os clipes selecionados.
// Respostas em texto simples: "OK|..." ou "ERR|mensagem".
//
// Coordenadas que o Premiere usa no script:
//   Motion > Position .......... normalizada pelo quadro da SEQUENCIA (0.5,0.5 = centro)
//   Motion > Anchor Point ...... normalizada pelo quadro do CLIPE (tamanho original da midia)
//   Transform > Anchor/Position  normalizadas pelo quadro do CLIPE
// Aqui dentro tudo e convertido para pixels, calculado, e convertido de volta.

var DA_MOTION_NAMES = { "AE.ADBE Motion": 1, "Motion": 1, "Movimento": 1, "Movimiento": 1, "Bewegung": 1, "Mouvement": 1, "Movimento ": 1 };
var DA_TRANSFORM_NAMES = { "AE.ADBE Geometry2": 1, "Transform": 1, "Transformar": 1, "Transformieren": 1, "Transformation": 1 };

var DA_lastUndo = null;   // copia dos valores antes do ultimo clique

function da_ok(s) { return "OK|" + (s === undefined ? "" : s); }
function da_err(s) { return "ERR|" + s; }

function da_ping() { return da_ok(app.version); }

// ---------------------------------------------------------------- utilidades

function da_q(s) { return '"' + String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\r?\n/g, " ") + '"'; }

function da_compName(c) {
    var n = "";
    try { if (c.matchName) n = String(c.matchName); } catch (e) {}
    var d = "";
    try { d = String(c.displayName); } catch (e) {}
    return { match: n, display: d };
}

function da_isMotion(c) {
    var n = da_compName(c);
    return !!(DA_MOTION_NAMES[n.match] || DA_MOTION_NAMES[n.display]);
}
function da_isTransform(c) {
    var n = da_compName(c);
    if (n.match) return n.match === "AE.ADBE Geometry2";
    return !!DA_TRANSFORM_NAMES[n.display];
}

function da_prop(comp, idx) {
    try { if (idx < comp.properties.numItems) return comp.properties[idx]; } catch (e) {}
    return null;
}

function da_isPoint(v) { return v && v.length === 2 && !isNaN(Number(v[0])) && !isNaN(Number(v[1])); }

// Motion: 0 Position, 1 Scale, 2 Scale Width, 3 Uniform Scale, 4 Rotation, 5 Anchor Point,
//         6 Anti-flicker, 7 Crop Left, 8 Crop Top, 9 Crop Right, 10 Crop Bottom (crop: Premiere 25+)
function da_motionProps(comp) {
    var m = {
        pos: da_prop(comp, 0), scale: da_prop(comp, 1), scaleW: da_prop(comp, 2), uniform: da_prop(comp, 3),
        rot: da_prop(comp, 4), anchor: da_prop(comp, 5),
        cropL: da_prop(comp, 7), cropT: da_prop(comp, 8), cropR: da_prop(comp, 9), cropB: da_prop(comp, 10)
    };
    if (!m.pos || !m.anchor || !da_isPoint(m.pos.getValue()) || !da_isPoint(m.anchor.getValue())) return null;
    return m;
}

// Transform: 0 Anchor Point, 1 Position, 2 Uniform Scale, 3 Scale (altura), 4 Scale Width,
//            5 Skew, 6 Skew Axis, 7 Rotation, ...
function da_transformProps(comp) {
    var t = {
        anchor: da_prop(comp, 0), pos: da_prop(comp, 1), uniform: da_prop(comp, 2),
        scale: da_prop(comp, 3), scaleW: da_prop(comp, 4), rot: da_prop(comp, 7)
    };
    if (!t.pos || !t.anchor || !da_isPoint(t.pos.getValue()) || !da_isPoint(t.anchor.getValue())) return null;
    return t;
}

function da_isKeyed(p) {
    try { return !!(p && p.isTimeVarying()); } catch (e) { return false; }
}

function da_keys(p) {
    var out = [];
    try {
        var k = p.getKeys();
        if (k) for (var i = 0; i < k.length; i++) out.push(k[i]);
    } catch (e) {}
    return out;
}

// Valor de uma propriedade num instante do clipe (t = Time em tempo de midia), ou o valor fixo
function da_val(p, t) {
    if (!p) return null;
    if (t && da_isKeyed(p)) {
        try { return p.getValueAtTime(t); } catch (e) {}
    }
    return p.getValue();
}

function da_num(p, t, fallback) {
    if (!p) return fallback;
    var v = da_val(p, t);
    v = Number(v);
    return isNaN(v) ? fallback : v;
}

function da_bool(p, t, fallback) {
    if (!p) return fallback;
    var v = da_val(p, t);
    if (v === true || v === false) return v;
    if (v === 1 || v === "1" || v === "true") return true;
    if (v === 0 || v === "0" || v === "false") return false;
    return fallback;
}

function da_secs(t) { return t ? Number(t.seconds) : 0; }

function da_timeFromSecs(s) {
    var t = new Time();
    t.seconds = s;
    return t;
}

// ---------------------------------------------------------------- tamanho da midia

function da_mediaSize(item, seqW, seqH) {
    var pi = null;
    try { pi = item.projectItem; } catch (e) {}
    if (pi) {
        try {
            var md = String(pi.getProjectMetadata());
            var m = md.match(/VideoInfo>\s*(\d+)\s*x\s*(\d+)/);
            if (m) {
                var w = Number(m[1]), h = Number(m[2]);
                if (w > 0 && h > 0) return { w: w, h: h, guess: false };
            }
        } catch (e) {}
        // sequencia aninhada
        try {
            if (pi.isSequence && pi.isSequence()) {
                var seqs = app.project.sequences;
                for (var i = 0; i < seqs.numSequences; i++) {
                    var s = seqs[i];
                    if (s.projectItem && s.projectItem.nodeId === pi.nodeId) {
                        return { w: Number(s.frameSizeHorizontal), h: Number(s.frameSizeVertical), guess: false };
                    }
                }
            }
        } catch (e) {}
    }
    // titulos, graficos, MOGRTs: o Premiere trata como um quadro do tamanho da sequencia
    return { w: seqW, h: seqH, guess: true };
}

// ---------------------------------------------------------------- clipes selecionados

function da_seq() {
    var s = null;
    try { s = app.project.activeSequence; } catch (e) {}
    return s;
}

// -> lista de objetos com tudo o que precisamos de cada clipe de video selecionado
function da_selected(seq) {
    var out = [];
    var sel = null;
    try { sel = seq.getSelection(); } catch (e) {}
    if (!sel) return out;
    var seqW = Number(seq.frameSizeHorizontal), seqH = Number(seq.frameSizeVertical);
    for (var i = 0; i < sel.length; i++) {
        var it = sel[i];
        if (!it) continue;
        try { if (String(it.mediaType) !== "Video") continue; } catch (e) { continue; }
        var motion = null, transform = null;
        try {
            for (var c = 0; c < it.components.numItems; c++) {
                var comp = it.components[c];
                if (!motion && da_isMotion(comp)) motion = da_motionProps(comp);
                else if (!transform && da_isTransform(comp)) transform = da_transformProps(comp);
            }
        } catch (e) {}
        if (!motion) {
            // nome desconhecido (outro idioma): procura pelo formato das propriedades
            try {
                for (var c2 = 0; c2 < it.components.numItems; c2++) {
                    var mm = da_motionProps(it.components[c2]);
                    if (mm && it.components[c2].properties.numItems >= 6) { motion = mm; break; }
                }
            } catch (e) {}
        }
        if (!motion) continue;
        out.push({
            item: it, motion: motion, transform: transform,
            media: da_mediaSize(it, seqW, seqH), seqW: seqW, seqH: seqH
        });
    }
    return out;
}

// Instante (em tempo de midia do clipe) que corresponde a agulha; se a agulha esta fora do
// clipe, usa a ponta mais proxima.
function da_clipTime(seq, it) {
    var ph = 0;
    try { ph = Number(seq.getPlayerPosition().seconds); } catch (e) {}
    var st = da_secs(it.start), en = da_secs(it.end), inp = da_secs(it.inPoint);
    if (ph < st) ph = st;
    if (ph > en - 0.001) ph = Math.max(st, en - 0.001);
    return da_timeFromSecs(ph - st + inp);
}

// ---------------------------------------------------------------- geometria (em pixels)

function da_rotate(x, y, deg) {
    var r = deg * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
    return [x * c - y * s, x * s + y * c];
}

// Estado geometrico de um clipe num instante t: tudo em pixels
function da_state(c, t) {
    var m = c.motion, W = c.media.w, H = c.media.h;
    var mp = da_val(m.pos, t), ma = da_val(m.anchor, t);
    var sc = da_num(m.scale, t, 100);
    var uni = da_bool(m.uniform, t, true);
    var sw = uni ? sc : da_num(m.scaleW, t, sc);
    var st = {
        W: W, H: H,
        mPos: [mp[0] * c.seqW, mp[1] * c.seqH],
        mAnc: [ma[0] * W, ma[1] * H],
        mSx: sw / 100, mSy: sc / 100,
        mRot: da_num(m.rot, t, 0),
        crop: [da_num(m.cropL, t, 0) / 100, da_num(m.cropT, t, 0) / 100, da_num(m.cropR, t, 0) / 100, da_num(m.cropB, t, 0) / 100],
        tr: null
    };
    if (c.transform) {
        var tf = c.transform;
        var tp = da_val(tf.pos, t), ta = da_val(tf.anchor, t);
        var tsc = da_num(tf.scale, t, 100);
        var tuni = da_bool(tf.uniform, t, true);
        var tsw = tuni ? tsc : da_num(tf.scaleW, t, tsc);
        st.tr = {
            pos: [tp[0] * W, tp[1] * H], anc: [ta[0] * W, ta[1] * H],
            sx: tsw / 100, sy: tsc / 100, rot: da_num(tf.rot, t, 0)
        };
    }
    return st;
}

// ponto da midia (px) -> depois do Transform (px da midia)
function da_applyTransform(st, p) {
    if (!st.tr) return [p[0], p[1]];
    var tr = st.tr;
    var v = da_rotate((p[0] - tr.anc[0]) * tr.sx, (p[1] - tr.anc[1]) * tr.sy, tr.rot);
    return [tr.pos[0] + v[0], tr.pos[1] + v[1]];
}

// ponto depois do Transform -> sequencia (px)
function da_applyMotion(st, p) {
    var v = da_rotate((p[0] - st.mAnc[0]) * st.mSx, (p[1] - st.mAnc[1]) * st.mSy, st.mRot);
    return [st.mPos[0] + v[0], st.mPos[1] + v[1]];
}

// retangulo visivel da midia (com o crop do Motion), em px da midia
function da_contentRect(st) {
    return {
        x0: st.W * st.crop[0], y0: st.H * st.crop[1],
        x1: st.W * (1 - st.crop[2]), y1: st.H * (1 - st.crop[3])
    };
}

// caixa do clipe na sequencia (px)
function da_bounds(st) {
    var r = da_contentRect(st);
    var pts = [[r.x0, r.y0], [r.x1, r.y0], [r.x1, r.y1], [r.x0, r.y1]];
    var b = { x0: 1e12, y0: 1e12, x1: -1e12, y1: -1e12 };
    for (var i = 0; i < 4; i++) {
        var q = da_applyMotion(st, da_applyTransform(st, pts[i]));
        if (q[0] < b.x0) b.x0 = q[0];
        if (q[0] > b.x1) b.x1 = q[0];
        if (q[1] < b.y0) b.y0 = q[1];
        if (q[1] > b.y1) b.y1 = q[1];
    }
    return b;
}

// Novo anchor/position para levar o anchor ao ponto (fx, fy) do conteudo (0..1),
// sem a imagem sair do lugar (compensate) ou com o anchor "puxando" a imagem (sem compensar).
// -> { mPos, mAnc, tPos, tAnc } em px
function da_solveAnchor(st, fx, fy, compensate, useTransform) {
    var r = da_contentRect(st);
    var p = [r.x0 + (r.x1 - r.x0) * fx, r.y0 + (r.y1 - r.y0) * fy];   // ponto alvo, px da midia
    var res = { mPos: st.mPos, mAnc: st.mAnc, tPos: null, tAnc: null };
    var pAfterT;   // onde o ponto alvo fica depois do Transform
    if (st.tr && useTransform) {
        var tr = st.tr;
        res.tAnc = p;
        if (compensate) {
            var dv = da_rotate((p[0] - tr.anc[0]) * tr.sx, (p[1] - tr.anc[1]) * tr.sy, tr.rot);
            res.tPos = [tr.pos[0] + dv[0], tr.pos[1] + dv[1]];
        } else {
            res.tPos = tr.pos;   // sem compensar: o ponto alvo vai para onde a Position esta
        }
        pAfterT = res.tPos;
    } else {
        pAfterT = da_applyTransform(st, p);
    }
    res.mAnc = pAfterT;
    if (compensate) {
        var mv = da_rotate((pAfterT[0] - st.mAnc[0]) * st.mSx, (pAfterT[1] - st.mAnc[1]) * st.mSy, st.mRot);
        res.mPos = [st.mPos[0] + mv[0], st.mPos[1] + mv[1]];
    } else {
        res.mPos = st.mPos;
    }
    return res;
}

// ---------------------------------------------------------------- desfazer

function da_snapProp(p) {
    if (!p) return null;
    var s = { p: p, keyed: da_isKeyed(p), value: null, keys: [] };
    if (s.keyed) {
        var ks = da_keys(p);
        for (var i = 0; i < ks.length; i++) s.keys.push({ t: ks[i], v: p.getValueAtKey(ks[i]) });
    } else {
        s.value = p.getValue();
    }
    return s;
}

function da_restoreProp(s) {
    if (!s || !s.p) return;
    if (s.keyed) {
        for (var i = 0; i < s.keys.length; i++) s.p.setValueAtKey(s.keys[i].t, s.keys[i].v, i === s.keys.length - 1);
    } else {
        s.p.setValue(s.value, true);
    }
}

function da_snapshot(list) {
    var snap = [];
    for (var i = 0; i < list.length; i++) {
        var c = list[i];
        snap.push(da_snapProp(c.motion.pos));
        snap.push(da_snapProp(c.motion.anchor));
        if (c.transform) {
            snap.push(da_snapProp(c.transform.pos));
            snap.push(da_snapProp(c.transform.anchor));
        }
    }
    return snap;
}

function da_undo() {
    if (!DA_lastUndo) return da_err("Nada para desfazer");
    try {
        for (var i = 0; i < DA_lastUndo.snap.length; i++) da_restoreProp(DA_lastUndo.snap[i]);
    } catch (e) {
        DA_lastUndo = null;
        return da_err("Nao deu para desfazer: " + e);
    }
    var label = DA_lastUndo.label;
    DA_lastUndo = null;
    return da_ok(label);
}

function da_canUndo() { return da_ok(DA_lastUndo ? DA_lastUndo.label : ""); }

// ---------------------------------------------------------------- escrita

function da_norm(px, w, h) { return [px[0] / w, px[1] / h]; }

// Escreve um ponto: se a propriedade tem keyframes, ajusta cada um com fn(t) -> [x,y] px;
// se nao tem, um valor so, calculado na agulha.
function da_writePoint(p, keyed, keyFn, staticPx, w, h) {
    if (!p) return;
    if (keyed) {
        var ks = da_keys(p);
        for (var i = 0; i < ks.length; i++) {
            p.setValueAtKey(ks[i], da_norm(keyFn(ks[i]), w, h), i === ks.length - 1);
        }
    } else {
        p.setValue(da_norm(staticPx, w, h), true);
    }
}

// ---------------------------------------------------------------- anchor point

// fx, fy: "0", "0.5", "1"; compensate: "1" ou "0"; useTransform: "1" ou "0"
function da_anchor(fx, fy, compensate, useTransform) {
    var seq = da_seq();
    if (!seq) return da_err("Abra uma sequencia");
    var list = da_selected(seq);
    if (!list.length) return da_err("Nenhum clipe de video selecionado");
    fx = Number(fx); fy = Number(fy);
    var comp = compensate !== "0", useT = useTransform !== "0";
    var snap;
    try { snap = da_snapshot(list); } catch (e) { return da_err("Nao consegui ler os clipes: " + e); }

    var done = 0, guessed = 0;
    try {
        for (var i = 0; i < list.length; i++) {
            var c = list[i];
            var now = da_clipTime(seq, c.item);
            var stNow = da_state(c, now);
            var solved = da_solveAnchor(stNow, fx, fy, comp, useT);
            if (c.media.guess) guessed++;

            var W = c.media.w, H = c.media.h;
            var hasT = c.transform && useT;

            // Transform primeiro (o Motion depende do resultado dele)
            if (hasT) {
                var tf = c.transform;
                var tAncKeyed = da_isKeyed(tf.anchor), tPosKeyed = da_isKeyed(tf.pos);
                // antes de escrever, guarda as solucoes de cada keyframe (os valores mudam ao escrever)
                var tAncMap = da_solveAtKeys(c, tf.anchor, tAncKeyed, fx, fy, comp, useT, "tAnc");
                var tPosMap = da_solveAtKeys(c, tf.pos, tPosKeyed, fx, fy, comp, useT, "tPos");
                var mAncMap = da_solveAtKeys(c, c.motion.anchor, da_isKeyed(c.motion.anchor), fx, fy, comp, useT, "mAnc");
                var mPosMap = da_solveAtKeys(c, c.motion.pos, da_isKeyed(c.motion.pos), fx, fy, comp, useT, "mPos");
                da_writePoint(tf.anchor, tAncKeyed, tAncMap, solved.tAnc, W, H);
                da_writePoint(tf.pos, tPosKeyed, tPosMap, solved.tPos, W, H);
                da_writePoint(c.motion.anchor, da_isKeyed(c.motion.anchor), mAncMap, solved.mAnc, W, H);
                da_writePoint(c.motion.pos, da_isKeyed(c.motion.pos), mPosMap, solved.mPos, c.seqW, c.seqH);
            } else {
                var mAncMap2 = da_solveAtKeys(c, c.motion.anchor, da_isKeyed(c.motion.anchor), fx, fy, comp, useT, "mAnc");
                var mPosMap2 = da_solveAtKeys(c, c.motion.pos, da_isKeyed(c.motion.pos), fx, fy, comp, useT, "mPos");
                da_writePoint(c.motion.anchor, da_isKeyed(c.motion.anchor), mAncMap2, solved.mAnc, W, H);
                da_writePoint(c.motion.pos, da_isKeyed(c.motion.pos), mPosMap2, solved.mPos, c.seqW, c.seqH);
            }
            done++;
        }
    } catch (e) {
        try { for (var r = 0; r < snap.length; r++) da_restoreProp(snap[r]); } catch (x) {}
        return da_err("Algo deu errado e eu voltei como estava: " + e);
    }
    DA_lastUndo = { snap: snap, label: "anchor" };
    return da_ok(done + "|" + guessed);
}

// Calcula a solucao em cada keyframe de uma propriedade ANTES de escrever qualquer coisa.
// Devolve uma funcao t -> px (procura pelo tempo do keyframe).
function da_solveAtKeys(c, p, keyed, fx, fy, comp, useT, field) {
    var table = [];
    if (keyed) {
        var ks = da_keys(p);
        for (var i = 0; i < ks.length; i++) {
            var st = da_state(c, ks[i]);
            table.push({ s: da_secs(ks[i]), v: da_solveAnchor(st, fx, fy, comp, useT)[field] });
        }
    }
    return function (t) {
        var s = da_secs(t);
        for (var j = 0; j < table.length; j++) if (Math.abs(table[j].s - s) < 1e-6) return table[j].v;
        return table.length ? table[0].v : [0, 0];
    };
}

// ---------------------------------------------------------------- align

// side: left | hcenter | right | top | vcenter | bottom ; target: seq | sel
function da_align(side, target) {
    var seq = da_seq();
    if (!seq) return da_err("Abra uma sequencia");
    var list = da_selected(seq);
    if (!list.length) return da_err("Nenhum clipe de video selecionado");
    if (target === "sel" && list.length < 2) return da_err("Selecione 2 ou mais clipes para alinhar a selecao");

    var boxes = [], guessed = 0;
    for (var i = 0; i < list.length; i++) {
        var c = list[i];
        boxes.push(da_bounds(da_state(c, da_clipTime(seq, c.item))));
        if (c.media.guess) guessed++;
    }

    var ref;
    if (target === "sel") {
        ref = { x0: 1e12, y0: 1e12, x1: -1e12, y1: -1e12 };
        for (var b = 0; b < boxes.length; b++) {
            ref.x0 = Math.min(ref.x0, boxes[b].x0); ref.y0 = Math.min(ref.y0, boxes[b].y0);
            ref.x1 = Math.max(ref.x1, boxes[b].x1); ref.y1 = Math.max(ref.y1, boxes[b].y1);
        }
    } else {
        ref = { x0: 0, y0: 0, x1: list[0].seqW, y1: list[0].seqH };
    }

    var snap;
    try { snap = da_snapshot(list); } catch (e) { return da_err("Nao consegui ler os clipes: " + e); }

    try {
        for (var k = 0; k < list.length; k++) {
            var cl = list[k], bx = boxes[k];
            var dx = 0, dy = 0;
            if (side === "left") dx = ref.x0 - bx.x0;
            else if (side === "right") dx = ref.x1 - bx.x1;
            else if (side === "hcenter") dx = (ref.x0 + ref.x1) / 2 - (bx.x0 + bx.x1) / 2;
            else if (side === "top") dy = ref.y0 - bx.y0;
            else if (side === "bottom") dy = ref.y1 - bx.y1;
            else if (side === "vcenter") dy = (ref.y0 + ref.y1) / 2 - (bx.y0 + bx.y1) / 2;
            else return da_err("Alinhamento desconhecido: " + side);
            if (Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6) continue;
            da_shiftPosition(cl, dx, dy);
        }
    } catch (e) {
        try { for (var r = 0; r < snap.length; r++) da_restoreProp(snap[r]); } catch (x) {}
        return da_err("Algo deu errado e eu voltei como estava: " + e);
    }
    DA_lastUndo = { snap: snap, label: "align" };
    return da_ok(list.length + "|" + guessed);
}

// Move o clipe dx,dy px na sequencia: todos os keyframes de Position andam juntos
function da_shiftPosition(c, dx, dy) {
    var p = c.motion.pos, nx = dx / c.seqW, ny = dy / c.seqH;
    if (da_isKeyed(p)) {
        var ks = da_keys(p), vals = [];
        for (var i = 0; i < ks.length; i++) vals.push(p.getValueAtKey(ks[i]));
        for (var j = 0; j < ks.length; j++) {
            p.setValueAtKey(ks[j], [Number(vals[j][0]) + nx, Number(vals[j][1]) + ny], j === ks.length - 1);
        }
    } else {
        var v = p.getValue();
        p.setValue([Number(v[0]) + nx, Number(v[1]) + ny], true);
    }
}

// ---------------------------------------------------------------- info para o painel

function da_info() {
    var seq = da_seq();
    if (!seq) return da_ok("0|0");
    var list = da_selected(seq);
    var g = 0;
    for (var i = 0; i < list.length; i++) if (list[i].media.guess) g++;
    return da_ok(list.length + "|" + g);
}
