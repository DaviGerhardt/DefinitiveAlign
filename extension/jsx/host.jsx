// DefinitiveAlign - by revmpt
// Lado do Premiere (ExtendScript, ES3): mexe no Anchor Point e alinha os clipes selecionados.
// Respostas em texto simples: "OK|..." ou "ERR|mensagem".
//
// Coordenadas que o Premiere usa no script:
//   Motion > Position .......... normalizada pelo quadro da SEQUENCIA (0.5,0.5 = centro)
//   Motion > Anchor Point ...... normalizada pelo quadro do CLIPE (tamanho original da midia)
//   Transform > Anchor/Position  ver da_tUnits (unidade conferida pelo Diagnostico)
// Aqui dentro tudo e convertido para pixels, calculado, e convertido de volta.
//
// Ordem de desenho: midia -> efeitos, de cima para baixo no Effect Controls -> Motion -> sequencia.
// Efeitos que desenham fora da imagem (Drop Shadow, Turbulent Displace...) ACIMA de um Transform
// fazem o Premiere aumentar a tela interna do clipe, e a conta do Transform erra: o painel avisa
// para colocar o Transform em primeiro.

var DA_MOTION_NAMES = { "AE.ADBE Motion": 1, "Motion": 1, "Movimento": 1, "Movimiento": 1, "Bewegung": 1, "Mouvement": 1 };
var DA_TRANSFORM_NAMES = { "AE.ADBE Geometry2": 1, "Transform": 1, "Transformar": 1, "Transformieren": 1, "Transformation": 1 };

var DA_lastUndo = null;   // copia dos valores antes do ultimo clique

function da_ok(s) { return "OK|" + (s === undefined ? "" : s); }
function da_err(s) { return "ERR|" + s; }

function da_ping() { return da_ok(app.version); }

// ---------------------------------------------------------------- utilidades

function da_q(s) { return '"' + String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\r?\n/g, " ") + '"'; }

// nome sem o sufixo do preset: "Transform (Pop In Normal)" -> "Transform"
function da_baseName(n) { return String(n).replace(/\s*\(.*$/, ""); }

function da_compName(c) {
    var n = "";
    try { if (c.matchName) n = String(c.matchName); } catch (e) {}
    var d = "";
    try { d = String(c.displayName); } catch (e) {}
    return { match: n, display: d };
}

function da_isMotion(c) {
    var n = da_compName(c);
    if (n.match) return !!DA_MOTION_NAMES[n.match] || /(^|\.)ADBE Motion$/.test(n.match);
    return !!DA_MOTION_NAMES[da_baseName(n.display)];
}
function da_isTransform(c) {
    var n = da_compName(c);
    if (n.match) return /(^|\.)ADBE Geometry2$/.test(n.match);
    return !!DA_TRANSFORM_NAMES[da_baseName(n.display)];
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

// Efeitos de cor e afins: nao mudam o tamanho da imagem, podem ficar acima do Transform
var DA_SAFE_RE = /Lumetri|Color|Colour|Cor\b|Cores|Brightness|Brilho|Contrast|Tint|Matiz|Levels|N.veis|Curve|Curva|Hue|Saturation|Satura|Exposure|Exposi..o|Gamma|Gama|Invert|Black|White|Tritone|Equalize|Equalizar|Proc Amp|LUT|Opacity|Opacidade|Time Remap|Remapea/i;

function da_isOpacity(c) {
    var n = da_compName(c);
    if (n.match) return /(^|\.)ADBE Opacity$/.test(n.match);
    return /^(Opacity|Opacidade|Opacidad|Deckkraft|Opacit.)$/.test(da_baseName(n.display));
}
// outros efeitos fixos do clipe (Time Remapping)
function da_isFixed(c) {
    var n = da_compName(c);
    return /Time Remap/i.test(n.match) || /^(Time Remapping|Remapeamento de tempo)$/i.test(da_baseName(n.display));
}
function da_indexOf(arr, v) { for (var i = 0; i < arr.length; i++) if (arr[i] === v) return i; return -1; }

// Efeitos que mexem na imagem e que o plugin nao sabe calcular: so avisa
var DA_WARN_RE = /Basic 3D|3D B.sico|Offset|Deslocamento de|Corner Pin|Fixa..o de canto|Mirror|Espelh|Motion Tile|Ladrilho|Crop|Cortar|Cortes|Zoom|Shake|Camera|C.mera|Warp|Distort|Lens|Lente|Spin|Rotate|Girar|Flip|Inverter/i;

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
        var motion = null, transforms = [], warns = [], above = [];
        try {
            // O script lista os efeitos na ordem contraria a do Effect Controls (no Premiere 26:
            // Opacity antes do Motion, e o ultimo efeito da lista primeiro). Descobre pela posicao
            // do Motion e do Opacity e poe os efeitos na ordem em que o Premiere desenha.
            var comps = [], iMotion = -1, iOpacity = -1;
            for (var c = 0; c < it.components.numItems; c++) {
                var comp = it.components[c];
                comps.push(comp);
                if (iMotion < 0 && da_isMotion(comp)) iMotion = c;
                if (iOpacity < 0 && da_isOpacity(comp)) iOpacity = c;
            }
            if (iMotion >= 0 && iOpacity >= 0 && iOpacity < iMotion) comps.reverse();
            var seenOther = [];
            for (var k = 0; k < comps.length; k++) {
                var cp = comps[k];
                if (!motion && da_isMotion(cp)) { motion = da_motionProps(cp); continue; }
                if (da_isOpacity(cp) || da_isFixed(cp)) continue;
                var nm = da_compName(cp), base = da_baseName(nm.display);
                if (da_isTransform(cp)) {
                    var tp = da_transformProps(cp);
                    if (tp) { tp.name = nm.display; transforms.push(tp); }
                    // efeito que desenha fora da imagem acima do Transform: a conta erra
                    for (var o = 0; o < seenOther.length; o++) if (da_indexOf(above, seenOther[o]) < 0) above.push(seenOther[o]);
                    continue;
                }
                if (!DA_SAFE_RE.test(base) && !DA_SAFE_RE.test(nm.match)) seenOther.push(base);
                if (DA_WARN_RE.test(base) || DA_WARN_RE.test(nm.match)) warns.push(base);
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
            item: it, motion: motion, transforms: transforms, warns: warns, above: above,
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

// Unidade das coordenadas do Transform: o quadro da midia (W x H).
// Se o Diagnostico mostrar outra coisa, e so trocar aqui.
function da_tUnits(c) { return { w: c.media.w, h: c.media.h }; }

// Transforms que entram na conta (o menu pode desligar)
function da_activeTransforms(c, useT) { return useT ? c.transforms : []; }

// ---------------------------------------------------------------- geometria (em pixels)

function da_rotate(x, y, deg) {
    var r = deg * Math.PI / 180, cs = Math.cos(r), sn = Math.sin(r);
    return [x * cs - y * sn, x * sn + y * cs];
}

function da_scaleOf(p, pw, pu, t) {
    var sc = da_num(p, t, 100);
    var uni = da_bool(pu, t, true);
    var sw = uni ? sc : da_num(pw, t, sc);
    return [sw / 100, sc / 100];
}

// Estado geometrico de um clipe num instante t: tudo em pixels.
// trs = Transforms em ordem; os que nao entram na conta ficam de fora (useT).
function da_state(c, t, useT) {
    var m = c.motion, W = c.media.w, H = c.media.h;
    var mp = da_val(m.pos, t), ma = da_val(m.anchor, t);
    var ms = da_scaleOf(m.scale, m.scaleW, m.uniform, t);
    var st = {
        W: W, H: H,
        mPos: [mp[0] * c.seqW, mp[1] * c.seqH],
        mAnc: [ma[0] * W, ma[1] * H],
        mSx: ms[0], mSy: ms[1],
        mRot: da_num(m.rot, t, 0),
        crop: [da_num(m.cropL, t, 0) / 100, da_num(m.cropT, t, 0) / 100, da_num(m.cropR, t, 0) / 100, da_num(m.cropB, t, 0) / 100],
        trs: []
    };
    var u = da_tUnits(c), list = da_activeTransforms(c, useT !== false);
    for (var i = 0; i < list.length; i++) {
        var tf = list[i];
        var tp = da_val(tf.pos, t), ta = da_val(tf.anchor, t);
        var ts = da_scaleOf(tf.scale, tf.scaleW, tf.uniform, t);
        st.trs.push({
            pos: [tp[0] * u.w, tp[1] * u.h], anc: [ta[0] * u.w, ta[1] * u.h],
            sx: ts[0], sy: ts[1], rot: da_num(tf.rot, t, 0)
        });
    }
    return st;
}

function da_applyOne(pos, anc, sx, sy, rot, p) {
    var v = da_rotate((p[0] - anc[0]) * sx, (p[1] - anc[1]) * sy, rot);
    return [pos[0] + v[0], pos[1] + v[1]];
}

// ponto da midia (px) -> sequencia (px), passando por todos os Transforms e pelo Motion
function da_toSeq(st, p) {
    var q = [p[0], p[1]];
    for (var i = 0; i < st.trs.length; i++) {
        var tr = st.trs[i];
        q = da_applyOne(tr.pos, tr.anc, tr.sx, tr.sy, tr.rot, q);
    }
    return da_applyOne(st.mPos, st.mAnc, st.mSx, st.mSy, st.mRot, q);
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
        var q = da_toSeq(st, pts[i]);
        if (q[0] < b.x0) b.x0 = q[0];
        if (q[0] > b.x1) b.x1 = q[0];
        if (q[1] < b.y0) b.y0 = q[1];
        if (q[1] > b.y1) b.y1 = q[1];
    }
    return b;
}

// Quanto cada anchor/position tem que andar (px) para levar o anchor ao ponto (fx, fy) do
// conteudo (0..1). Com compensate, a imagem fica onde esta no instante de st.
// -> { trs: [{ dAnc, dPos }...], mAnc: d, mPos: d }
function da_solveAnchor(st, fx, fy, compensate) {
    var r = da_contentRect(st);
    var p = [r.x0 + (r.x1 - r.x0) * fx, r.y0 + (r.y1 - r.y0) * fy];   // ponto alvo, px da midia
    var res = { trs: [], mAnc: [0, 0], mPos: [0, 0] };
    // p = onde o ponto alvo esta antes de cada etapa (ja com as etapas anteriores corrigidas)
    for (var i = 0; i < st.trs.length; i++) {
        var tr = st.trs[i];
        var dAnc = [p[0] - tr.anc[0], p[1] - tr.anc[1]];
        var dPos = [0, 0];
        if (compensate) dPos = da_rotate(dAnc[0] * tr.sx, dAnc[1] * tr.sy, tr.rot);
        res.trs.push({ dAnc: dAnc, dPos: dPos });
        p = [tr.pos[0] + dPos[0], tr.pos[1] + dPos[1]];   // depois desta etapa o alvo cai na Position
    }
    res.mAnc = [p[0] - st.mAnc[0], p[1] - st.mAnc[1]];
    if (compensate) res.mPos = da_rotate(res.mAnc[0] * st.mSx, res.mAnc[1] * st.mSy, st.mRot);
    return res;
}

// Uma etapa (um Transform ou o Motion) esta "animada" quando o Scale ou a Rotation tem keyframes:
// zoom, pop in, pop out, giro. Nessas, a Position fica parada e a animacao sai do anchor.
function da_stageAnimated(scale, scaleW, rot) {
    return da_isKeyed(scale) || da_isKeyed(scaleW) || da_isKeyed(rot);
}

// Instante em que a imagem fica no lugar depois do clique: o keyframe de Scale em que as etapas
// animadas estao mais perto de 100% (o tamanho natural). Pop in 0 -> 100: o fim. Zoom in
// 100 -> 200: o comeco. Sem Scale animado: a agulha.
function da_refTime(seq, c, useT) {
    var now = da_clipTime(seq, c.item);
    var stages = [{ scale: c.motion.scale, scaleW: c.motion.scaleW, idx: -1 }];
    var trs = da_activeTransforms(c, useT);
    for (var i = 0; i < trs.length; i++) stages.push({ scale: trs[i].scale, scaleW: trs[i].scaleW, idx: i });
    var cand = [], animated = [];
    for (var j = 0; j < stages.length; j++) {
        var sg = stages[j], any = false;
        var ps = [sg.scale, sg.scaleW];
        for (var p = 0; p < ps.length; p++) {
            if (ps[p] && da_isKeyed(ps[p])) {
                any = true;
                var ks = da_keys(ps[p]);
                for (var k = 0; k < ks.length; k++) cand.push(ks[k]);
            }
        }
        if (any) animated.push(sg.idx);
    }
    if (!cand.length) return now;
    var best = now, bestD = 1e12;
    for (var q = 0; q < cand.length; q++) {
        var dd = da_distFrom100(da_state(c, cand[q], useT), animated);
        if (dd < bestD - 1e-9) { bestD = dd; best = cand[q]; }
    }
    return best;
}

// quao longe de 100% estao as etapas animadas (0 = tamanho natural)
function da_distFrom100(st, animated) {
    var a = 1;
    for (var i = 0; i < animated.length; i++) {
        var ix = animated[i];
        if (ix < 0) a *= Math.abs(st.mSx * st.mSy);
        else a *= Math.abs(st.trs[ix].sx * st.trs[ix].sy);
    }
    if (a < 1e-9) return 1e9;   // imagem sumida (scale 0): nunca e a referencia
    return Math.abs(Math.log(a));
}

// ---------------------------------------------------------------- escrita
// Tudo vira uma lista de escritas, feitas no fim de uma vez; so a ultima pede para o Premiere
// redesenhar (sem isso ele mostra 1 frame com o anchor novo e a Position antiga).

// Soma (dx, dy) px a um ponto: com keyframes, em todos eles (a animacao anda junta).
function da_queueShift(writes, p, dx, dy, w, h) {
    if (!p || (Math.abs(dx) < 1e-9 && Math.abs(dy) < 1e-9)) return;
    var nx = dx / w, ny = dy / h;
    if (da_isKeyed(p)) {
        var ks = da_keys(p);
        for (var i = 0; i < ks.length; i++) {
            var v = p.getValueAtKey(ks[i]);
            writes.push({ p: p, t: ks[i], v: [Number(v[0]) + nx, Number(v[1]) + ny] });
        }
    } else {
        var v2 = p.getValue();
        writes.push({ p: p, t: null, v: [Number(v2[0]) + nx, Number(v2[1]) + ny] });
    }
}

// Poe o mesmo ponto (px) em todos os keyframes (ou no valor fixo): a Position fica parada.
function da_queueSet(writes, p, px, w, h) {
    if (!p) return;
    var v = [px[0] / w, px[1] / h];
    if (da_isKeyed(p)) {
        var ks = da_keys(p);
        for (var i = 0; i < ks.length; i++) writes.push({ p: p, t: ks[i], v: v });
    } else {
        writes.push({ p: p, t: null, v: v });
    }
}

function da_flush(writes) {
    for (var i = 0; i < writes.length; i++) {
        var w = writes[i], ui = (i === writes.length - 1);
        if (w.t) w.p.setValueAtKey(w.t, w.v, ui);
        else w.p.setValue(w.v, ui);
    }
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

function da_restore(snap) {
    var writes = [];
    for (var i = 0; i < snap.length; i++) {
        var s = snap[i];
        if (!s || !s.p) continue;
        if (s.keyed) for (var k = 0; k < s.keys.length; k++) writes.push({ p: s.p, t: s.keys[k].t, v: s.keys[k].v });
        else writes.push({ p: s.p, t: null, v: s.value });
    }
    da_flush(writes);
}

function da_snapshot(list) {
    var snap = [];
    for (var i = 0; i < list.length; i++) {
        var c = list[i];
        snap.push(da_snapProp(c.motion.pos));
        snap.push(da_snapProp(c.motion.anchor));
        for (var k = 0; k < c.transforms.length; k++) {
            snap.push(da_snapProp(c.transforms[k].pos));
            snap.push(da_snapProp(c.transforms[k].anchor));
        }
    }
    return snap;
}

function da_undo() {
    if (!DA_lastUndo) return da_err("Nada para desfazer");
    try {
        da_restore(DA_lastUndo.snap);
    } catch (e) {
        DA_lastUndo = null;
        return da_err("Nao deu para desfazer: " + e);
    }
    var label = DA_lastUndo.label;
    DA_lastUndo = null;
    return da_ok(label);
}

function da_canUndo() { return da_ok(DA_lastUndo ? DA_lastUndo.label : ""); }

// resposta: clipes | clipes com tamanho aproximado | efeitos que podem atrapalhar (separados por ;)
// resposta: clipes | clipes com tamanho aproximado | efeitos que podem atrapalhar (;) |
//           efeitos acima de um Transform (;)
function da_summary(list) {
    var g = 0, w = [], ab = [], seen = {}, seenA = {};
    for (var i = 0; i < list.length; i++) {
        if (list[i].media.guess) g++;
        for (var k = 0; k < list[i].warns.length; k++) {
            var n = list[i].warns[k];
            if (!seen[n]) { seen[n] = 1; w.push(n); }
        }
        for (var j = 0; j < list[i].above.length; j++) {
            var a = list[i].above[j];
            if (!seenA[a]) { seenA[a] = 1; ab.push(a); }
        }
    }
    return list.length + "|" + g + "|" + w.join(";").replace(/\|/g, "/") + "|" + ab.join(";").replace(/\|/g, "/");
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
    var snap, writes = [];
    try {
        snap = da_snapshot(list);
        for (var i = 0; i < list.length; i++) {
            var c = list[i];
            var st = da_state(c, da_refTime(seq, c, useT), useT);
            var d = da_solveAnchor(st, fx, fy, comp);
            var u = da_tUnits(c), trs = da_activeTransforms(c, useT);
            // Position de cada etapa: se a etapa tem zoom/pop/giro, fica PARADA no valor que deixa a
            // imagem no lugar no instante de referencia (a animacao de Position feita a mao e
            // substituida, para o zoom terminar no anchor). Sem isso (um slide, por exemplo), todos
            // os keyframes andam juntos e a animacao e mantida.
            for (var k = 0; k < trs.length; k++) {
                var tf = trs[k], trd = d.trs[k], trst = st.trs[k];
                da_queueShift(writes, tf.anchor, trd.dAnc[0], trd.dAnc[1], u.w, u.h);
                if (comp && da_stageAnimated(tf.scale, tf.scaleW, tf.rot)) {
                    da_queueSet(writes, tf.pos, [trst.pos[0] + trd.dPos[0], trst.pos[1] + trd.dPos[1]], u.w, u.h);
                } else {
                    da_queueShift(writes, tf.pos, trd.dPos[0], trd.dPos[1], u.w, u.h);
                }
            }
            var m = c.motion;
            da_queueShift(writes, m.anchor, d.mAnc[0], d.mAnc[1], c.media.w, c.media.h);
            if (comp && da_stageAnimated(m.scale, m.scaleW, m.rot)) {
                da_queueSet(writes, m.pos, [st.mPos[0] + d.mPos[0], st.mPos[1] + d.mPos[1]], c.seqW, c.seqH);
            } else {
                da_queueShift(writes, m.pos, d.mPos[0], d.mPos[1], c.seqW, c.seqH);
            }
        }
    } catch (e) {
        return da_err("Nao consegui ler os clipes: " + e);
    }
    try {
        da_flush(writes);
    } catch (e2) {
        try { da_restore(snap); } catch (x) {}
        return da_err("Algo deu errado e eu voltei como estava: " + e2);
    }
    DA_lastUndo = { snap: snap, label: "anchor" };
    return da_ok(da_summary(list));
}

// ---------------------------------------------------------------- align

// side: left | hcenter | right | top | vcenter | bottom | center ; target: seq | sel
function da_align(side, target, useTransform) {
    var seq = da_seq();
    if (!seq) return da_err("Abra uma sequencia");
    var list = da_selected(seq);
    if (!list.length) return da_err("Nenhum clipe de video selecionado");
    if (target === "sel" && list.length < 2) return da_err("Selecione 2 ou mais clipes para alinhar a selecao");
    var useT = useTransform !== "0";

    var boxes = [];
    for (var i = 0; i < list.length; i++) {
        boxes.push(da_bounds(da_state(list[i], da_clipTime(seq, list[i].item), useT)));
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

    var snap, writes = [];
    try {
        snap = da_snapshot(list);
        for (var k = 0; k < list.length; k++) {
            var cl = list[k], bx = boxes[k];
            var dx = 0, dy = 0;
            var cx = (ref.x0 + ref.x1) / 2 - (bx.x0 + bx.x1) / 2, cy = (ref.y0 + ref.y1) / 2 - (bx.y0 + bx.y1) / 2;
            if (side === "left") dx = ref.x0 - bx.x0;
            else if (side === "right") dx = ref.x1 - bx.x1;
            else if (side === "hcenter") dx = cx;
            else if (side === "top") dy = ref.y0 - bx.y0;
            else if (side === "bottom") dy = ref.y1 - bx.y1;
            else if (side === "vcenter") dy = cy;
            else if (side === "center") { dx = cx; dy = cy; }
            else return da_err("Alinhamento desconhecido: " + side);
            da_queueShift(writes, cl.motion.pos, dx, dy, cl.seqW, cl.seqH);
        }
    } catch (e) {
        return da_err("Nao consegui ler os clipes: " + e);
    }
    try {
        da_flush(writes);
    } catch (e2) {
        try { da_restore(snap); } catch (x) {}
        return da_err("Algo deu errado e eu voltei como estava: " + e2);
    }
    DA_lastUndo = { snap: snap, label: "align" };
    return da_ok(da_summary(list));
}

// ---------------------------------------------------------------- info para o painel

function da_info() {
    var seq = da_seq();
    if (!seq) return da_ok("0|0||");
    return da_ok(da_summary(da_selected(seq)));
}

// ---------------------------------------------------------------- diagnostico
// Texto com tudo o que o script le dos clipes selecionados, para conferir as unidades.

function da_fmt(v) {
    if (v === null || v === undefined) return String(v);
    if (typeof v === "object" && v.length !== undefined) {
        var a = [];
        for (var i = 0; i < v.length; i++) a.push(da_fmt(v[i]));
        return "[" + a.join(", ") + "]";
    }
    if (typeof v === "number") return String(Math.round(v * 1000000) / 1000000);
    return String(v);
}

function da_diag() {
    var L = [];
    L.push("DefinitiveAlign - diagnostico");
    try { L.push("Premiere " + app.version + " (build " + app.build + ")"); } catch (e) { L.push("Premiere ?"); }
    var seq = da_seq();
    if (!seq) return da_ok(L.join("\n") + "\nSem sequencia ativa");
    L.push("Sequencia: " + seq.name + "  " + seq.frameSizeHorizontal + " x " + seq.frameSizeVertical);
    try { L.push("Agulha: " + seq.getPlayerPosition().seconds + " s"); } catch (e) {}
    var sel = null;
    try { sel = seq.getSelection(); } catch (e) {}
    if (!sel || !sel.length) return da_ok(L.join("\n") + "\nNenhum clipe selecionado");
    var seqW = Number(seq.frameSizeHorizontal), seqH = Number(seq.frameSizeVertical);
    for (var i = 0; i < sel.length; i++) {
        var it = sel[i];
        L.push("");
        try { L.push("== Clipe " + (i + 1) + ": " + it.name + "  (" + it.mediaType + ")"); } catch (e) { L.push("== Clipe " + (i + 1)); }
        try { if (String(it.mediaType) !== "Video") continue; } catch (e) { continue; }
        try {
            L.push("inicio " + it.start.seconds + " s, fim " + it.end.seconds + " s, inPoint " + it.inPoint.seconds + " s");
        } catch (e) {}
        var ms = da_mediaSize(it, seqW, seqH);
        L.push("tamanho da midia usado: " + ms.w + " x " + ms.h + (ms.guess ? " (CHUTE: tamanho da sequencia)" : ""));
        try {
            var md = String(it.projectItem.getProjectMetadata());
            var m = md.match(/VideoInfo>([^<]*)</);
            L.push("VideoInfo: " + (m ? m[1] : "(nao achei)"));
        } catch (e) { L.push("VideoInfo: erro " + e); }
        try {
            var sl = da_selected(seq);
            for (var q = 0; q < sl.length; q++) if (sl[q].item === it) {
                L.push("Transforms (ordem do Effect Controls): " + sl[q].transforms.length +
                    "  | acima de um Transform: " + (sl[q].above.length ? sl[q].above.join(", ") : "nada"));
            }
        } catch (e) {}
        try {
            for (var c = 0; c < it.components.numItems; c++) {
                var comp = it.components[c];
                var nm = da_compName(comp);
                L.push("-- efeito " + c + ": " + nm.display + "  [" + nm.match + "]" +
                    (da_isMotion(comp) ? "  = MOTION" : "") + (da_isTransform(comp) ? "  = TRANSFORM" : ""));
                for (var p = 0; p < comp.properties.numItems; p++) {
                    var pr = comp.properties[p];
                    var line = "   " + p + " " + pr.displayName + " = ";
                    try { line += da_fmt(pr.getValue()); } catch (e) { line += "(sem valor)"; }
                    if (da_isKeyed(pr)) {
                        var ks = da_keys(pr);
                        line += "  | " + ks.length + " keyframes";
                        if (ks.length) {
                            try {
                                line += ", 1o em " + da_fmt(ks[0].seconds) + " s = " + da_fmt(pr.getValueAtKey(ks[0]));
                                line += ", ultimo em " + da_fmt(ks[ks.length - 1].seconds) + " s = " + da_fmt(pr.getValueAtKey(ks[ks.length - 1]));
                            } catch (e) {}
                        }
                    }
                    L.push(line);
                }
            }
        } catch (e) { L.push("erro lendo efeitos: " + e); }
    }
    return da_ok(L.join("\n"));
}
