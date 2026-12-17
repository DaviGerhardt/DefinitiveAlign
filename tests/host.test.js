// Testa as contas do host.jsx com um Premiere de mentira: node tests/host.test.js
const fs = require('fs'), vm = require('vm'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'extension', 'jsx', 'host.jsx'), 'utf8');

function Time() { this.seconds = 0; }
let uiLog = [];
// v: valor fixo; k: { segundos: valor } quando tem keyframes
function prop(name, v, k) {
  return {
    displayName: name, v: v, k: k || null,
    isTimeVarying() { return !!this.k; },
    getKeys() { return Object.keys(this.k).map(Number).sort((a, b) => a - b).map(s => { const t = new Time(); t.seconds = s; return t; }); },
    getValueAtKey(t) { return this.k[t.seconds]; },
    setValueAtKey(t, v, ui) { this.k[t.seconds] = v; uiLog.push(!!ui); },
    getValueAtTime(t) {
      const ks = Object.keys(this.k).map(Number).sort((a, b) => a - b), s = t.seconds;
      if (s <= ks[0]) return this.k[ks[0]];
      if (s >= ks[ks.length - 1]) return this.k[ks[ks.length - 1]];
      for (let i = 0; i < ks.length - 1; i++) if (s >= ks[i] && s <= ks[i + 1]) {
        const a = this.k[ks[i]], b = this.k[ks[i + 1]], f = (s - ks[i]) / (ks[i + 1] - ks[i]);
        return Array.isArray(a) ? [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f] : a + (b - a) * f;
      }
    },
    getValue() { return this.k ? this.getValueAtTime({ seconds: 0 }) : this.v; },
    setValue(v, ui) { this.v = v; uiLog.push(!!ui); },
  };
}
function list(a) { const o = a.slice(); o.numItems = a.length; return o; }
// o.m: motion { pos, anc, scale, rot, cl.. , posK, scaleK }; o.ts: [transform { anc, pos, scale, rot, posK, scaleK, ancK }]
function clip(o) {
  const m = o.m;
  const mp = list([prop('Position', m.pos, m.posK), prop('Scale', m.scale, m.scaleK), prop('Scale Width', m.scale), prop('Uniform Scale', true),
    prop('Rotation', m.rot || 0), prop('Anchor Point', m.anc, m.ancK), prop('Anti-flicker Filter', 0),
    prop('Crop Left', m.cl || 0), prop('Crop Top', m.ct || 0), prop('Crop Right', m.cr || 0), prop('Crop Bottom', m.cb || 0)]);
  // Efeitos na ordem do Effect Controls (de cima para baixo). o.ui: lista de 'T0', 'T1', ...,
  // 'Turbulent Displace', 'Drop Shadow'... (padrao: os Transforms e depois o Turbulent Displace)
  const ui = o.ui || (o.ts || []).map((t, i) => 'T' + i).concat(['Turbulent Displace']);
  const tps = (o.ts || []).map((t) => list([prop('Anchor Point', t.anc, t.ancK), prop('Position', t.pos, t.posK), prop('Uniform Scale', true),
      prop('Scale', t.scale || 100, t.scaleK), prop('Scale Width', 100), prop('Skew', 0), prop('Skew Axis', 0), prop('Rotation', t.rot || 0)]));
  const effects = ui.map(n => /^T\d+$/.test(n)
    ? { matchName: 'AE.ADBE Geometry2', displayName: 'Transform', properties: tps[+n.slice(1)] }
    : { matchName: 'AE.ADBE ' + n, displayName: n + ' (Preset)', properties: list([prop('Amount', 50)]) });
  // como o Premiere 26 lista: Opacity, Motion e os efeitos de baixo para cima
  const comps = [
    { matchName: 'AE.ADBE Opacity', displayName: 'Opacity', properties: list([prop('Opacity', 100)]) },
    { matchName: 'AE.ADBE Motion', displayName: 'Motion', properties: mp },
  ].concat(effects.slice().reverse());
  return {
    name: 'img.jpg', mediaType: 'Video', components: list(comps), start: { seconds: 0 }, end: { seconds: 10 }, inPoint: { seconds: 0 },
    projectItem: { getProjectMetadata() { return '<x:Column.Intrinsic.VideoInfo>' + o.w + ' x ' + o.h + ' (1.0)</x>'; } },
    m: mp, t: tps,
  };
}

let sel = [], playhead = 2;
const ctx = {
  Time, Math, Number, String, isNaN,
  app: { version: '26.3', build: '1', project: { activeSequence: {
    name: 'Seq', frameSizeHorizontal: 1920, frameSizeVertical: 1080,
    getSelection() { return sel; }, getPlayerPosition() { return { seconds: playhead }; },
  } } },
};
vm.createContext(ctx);
vm.runInContext(src, ctx);
const run = s => vm.runInContext(s, ctx);
const bAt = (i, s, useT) => run('(function(){var l=da_selected(app.project.activeSequence);return da_bounds(da_state(l[' + i + '], da_timeFromSecs(' + s + '),' + (useT !== false) + '));})()');

let fail = 0;
const r3 = x => JSON.stringify(x, (k, v) => typeof v === 'number' ? Math.round(v * 1000) / 1000 : v);
function eq(name, a, b) {
  const ok = r3(a) === r3(b);
  console.log(ok ? 'ok  ' : 'FAIL', name, ok ? '' : r3(a) + ' vs ' + r3(b));
  if (!ok) fail++;
}
function okRes(name, r) { const ok = String(r).indexOf('OK|') === 0; console.log(ok ? 'ok  ' : 'FAIL', name, r); if (!ok) fail++; }

// 1: imagem 1000x500, scale 50, rot 30, crop esquerdo 10%
let c = clip({ w: 1000, h: 500, m: { pos: [0.3, 0.4], anc: [0.5, 0.5], scale: 50, rot: 30, cl: 10 } }); sel = [c];
let b0 = bAt(0, 2);
okRes('anchor TL', run('da_anchor("0","0","1","1")'));
eq('anchor TL: imagem no mesmo lugar', bAt(0, 2), b0);
eq('anchor no canto do conteudo (com crop)', [c.m[5].v[0] * 1000, c.m[5].v[1] * 500], [100, 0]);
okRes('align left', run('da_align("left","seq","1")'));
eq('esquerda x0=0', bAt(0, 2).x0, 0);
run('da_align("bottom","seq","1")'); eq('base y1=1080', bAt(0, 2).y1, 1080);
run('da_align("hcenter","seq","1")'); let bb = bAt(0, 2); eq('centro horizontal', (bb.x0 + bb.x1) / 2, 960);
const before = r3(bAt(0, 2)); run('da_align("hcenter","seq","1")'); eq('apertar 2x nao muda', r3(bAt(0, 2)), before);
run('da_align("center","seq","1")'); bb = bAt(0, 2); eq('shift: centro nos dois eixos', [(bb.x0 + bb.x1) / 2, (bb.y0 + bb.y1) / 2], [960, 540]);
okRes('desfazer', run('da_undo()')); bb = bAt(0, 2); eq('desfazer volta so o ultimo', (bb.x0 + bb.x1) / 2, 960); eq('desfazer: y antigo', bb.y1, 1080);

// 2: pop in "assado": Transform com keyframe em todo frame (scale 0 -> 100 em 0,5 s, position fixa em todos)
const F = 1 / 30, scaleK = {}, posK = {};
for (let i = 0; i <= 30; i++) { const s = +(i * F).toFixed(6); scaleK[s] = Math.min(100, i * 100 / 15); posK[s] = [0.5, 0.5]; }
c = clip({ w: 734, h: 983, m: { pos: [0.4, 0.55], anc: [0.5, 0.5], scale: 83 }, ts: [{ anc: [0.5, 0.5], pos: [0.5, 0.5], posK, scaleK }] }); sel = [c];
playhead = 0; // agulha no comeco do pop (scale 0): nao pode atrapalhar
const rest = bAt(0, 1);
uiLog = [];
okRes('pop in: anchor na base', run('da_anchor("0.5","1","1","1")'));
eq('pop in: no fim a imagem esta onde estava', bAt(0, 1), rest);
let mid = bAt(0, 0.25);
eq('pop in: cresce a partir da base (y1 fixo)', mid.y1, rest.y1);
eq('pop in: centro horizontal fixo', (mid.x0 + mid.x1) / 2, (rest.x0 + rest.x1) / 2);
eq('so a ultima escrita redesenha', uiLog.filter(Boolean).length + '/' + (uiLog[uiLog.length - 1] ? 'ultima' : 'outra'), '1/ultima');
okRes('pop in: anchor no canto sup. esquerdo', run('da_anchor("0","0","1","1")'));
eq('pop in TL: fim no lugar', bAt(0, 1), rest);
mid = bAt(0, 0.2); eq('pop in TL: cresce do canto', [mid.x0, mid.y0], [rest.x0, rest.y0]);

// 3: dois Transforms, o pop no segundo
c = clip({ w: 1920, h: 1080, m: { pos: [0.5, 0.5], anc: [0.5, 0.5], scale: 40, rot: -15 },
  ts: [{ anc: [0.5, 0.5], pos: [0.6, 0.4], scale: 80, rot: 10 }, { anc: [0.5, 0.5], pos: [0.5, 0.5], scaleK: { 0: 0, 0.5: 100, 3: 100 } }] }); sel = [c];
playhead = 2;
const rest3 = bAt(0, 2);
okRes('2 transforms: anchor na esquerda', run('da_anchor("0","0.5","1","1")'));
eq('2 transforms: fim no lugar', bAt(0, 2), rest3);
// durante o pop, o ponto do meio da borda esquerda fica parado
const leftMid = s => run('(function(){var l=da_selected(app.project.activeSequence);var st=da_state(l[0], da_timeFromSecs(' + s + '),true);return da_toSeq(st,[0,540]);})()');
eq('2 transforms: cresce a partir da esquerda', leftMid(0.2), leftMid(2));

// 4: alinhar a selecao
const a = clip({ w: 800, h: 800, m: { pos: [0.2, 0.3], anc: [0.5, 0.5], scale: 30 } });
const d = clip({ w: 800, h: 800, m: { pos: [0.7, 0.6], anc: [0.5, 0.5], scale: 20 } }); sel = [a, d];
const ref = Math.min(bAt(0, 2).x0, bAt(1, 2).x0);
okRes('selecao left', run('da_align("left","sel","1")')); eq('selecao a', bAt(0, 2).x0, ref); eq('selecao d', bAt(1, 2).x0, ref);
sel = [a]; eq('selecao com 1 clipe avisa', run('da_align("left","sel","1")').indexOf('ERR|'), 0);

// 5: Alt (sem compensar): o canto vai para onde a Position esta
c = clip({ w: 1000, h: 1000, m: { pos: [0.5, 0.5], anc: [0.5, 0.5], scale: 100 } }); sel = [c];
run('da_anchor("0","0","0","1")'); eq('alt: canto na Position', [bAt(0, 2).x0, bAt(0, 2).y0], [960, 540]);

// 6: diagnostico
const dg = run('da_diag()');
okRes('diagnostico', dg.split('\n')[0]);
eq('diagnostico lista o Motion', /= MOTION/.test(dg), true);
eq('resumo do Turbulent Displace nao avisa', run('da_info()'), 'OK|1|0||');

// 7: Transform abaixo do Drop Shadow e do Turbulent Displace (como no print): avisa
c = clip({ w: 735, h: 669, m: { pos: [0.5, 0.5], anc: [0.5, 0.5], scale: 100 }, ts: [{ anc: [0.5, 0.5], pos: [0.5, 0.5] }],
  ui: ['Turbulent Displace', 'Drop Shadow', 'T0'] }); sel = [c];
eq('Transform por ultimo: avisa', run('da_info()'), 'OK|1|0||Turbulent Displace;Drop Shadow');
c = clip({ w: 735, h: 669, m: { pos: [0.5, 0.5], anc: [0.5, 0.5], scale: 100 }, ts: [{ anc: [0.5, 0.5], pos: [0.5, 0.5] }],
  ui: ['T0', 'Turbulent Displace', 'Drop Shadow'] }); sel = [c];
eq('Transform em primeiro: nao avisa', run('da_info()'), 'OK|1|0||');
c = clip({ w: 735, h: 669, m: { pos: [0.5, 0.5], anc: [0.5, 0.5], scale: 100 }, ts: [{ anc: [0.5, 0.5], pos: [0.5, 0.5] }],
  ui: ['Lumetri Color', 'T0'] }); sel = [c];
eq('Lumetri acima do Transform: nao avisa', run('da_info()'), 'OK|1|0||');

// 8: zoom no chat (como no print): video 1920x1080, Transform so com Scale 100 -> 200
const tl = (ix, s) => run('(function(){var l=da_selected(app.project.activeSequence);var st=da_state(l[' + ix + '], da_timeFromSecs(' + s + '),true);return da_toSeq(st,[0,1080]);})()');
c = clip({ w: 1920, h: 1080, m: { pos: [0.5, 0.5], anc: [0.5, 0.5], scale: 100 }, ts: [{ anc: [0.5, 0.5], pos: [0.5, 0.5], scaleK: { 13.5: 100, 14.1: 200 } }] }); sel = [c];
playhead = 14.1;   // agulha no fim do zoom: nao pode atrapalhar
let start = bAt(0, 13.5);
okRes('zoom so Scale: seta inferior esquerda', run('da_anchor("0","1","1","1")'));
eq('zoom: o comeco fica no lugar (sem preto)', bAt(0, 13.5), start);
eq('zoom: termina no canto inferior esquerdo (canto preso)', tl(0, 14.1), [0, 1080]);
eq('zoom: anchor do Transform em 0 / 1080', [c.t[0][0].v[0] * 1920, c.t[0][0].v[1] * 1080], [0, 1080]);

// 9: zoom feito a mao: Position 960,540 -> 1900,10 e Scale 100 -> 200 (keyframes nos mesmos tempos)
c = clip({ w: 1920, h: 1080, m: { pos: [0.5, 0.5], anc: [0.5, 0.5], scale: 100 },
  ts: [{ anc: [0.5, 0.5], pos: [0.5, 0.5], posK: { 13.5: [0.5, 0.5], 14.1: [1900 / 1920, 10 / 1080] }, scaleK: { 13.5: 100, 14.1: 200 } }] }); sel = [c];
start = bAt(0, 13.5);
okRes('zoom a mao: seta inferior esquerda', run('da_anchor("0","1","1","1")'));
eq('zoom a mao: comeco no lugar', bAt(0, 13.5), start);
eq('zoom a mao: termina no anchor (canto preso)', tl(0, 14.1), [0, 1080]);
eq('zoom a mao: Position parada em todos os keyframes', [c.t[0][1].k[13.5].map(v => v), c.t[0][1].k[14.1]].map(v => [v[0] * 1920, v[1] * 1080]), [[0, 1080], [0, 1080]]);

// 10: slide (so Position animada, sem Scale animado): a animacao e mantida
c = clip({ w: 1920, h: 1080, m: { pos: [0.5, 0.5], anc: [0.5, 0.5], scale: 50, posK: { 0: [0, 0.5], 1: [0.5, 0.5] } } }); sel = [c];
playhead = 1;
const s0 = bAt(0, 0), s1 = bAt(0, 1);
okRes('slide: seta da direita', run('da_anchor("1","0.5","1","1")'));
eq('slide: comeco do slide igual', bAt(0, 0), s0);
eq('slide: fim do slide igual', bAt(0, 1), s1);

// 11: pop com exagero 0 -> 110 -> 100: no 100 a imagem esta no lugar e o pop sai da direita
c = clip({ w: 735, h: 669, m: { pos: [0.5, 0.5], anc: [0.5, 0.5], scale: 100 }, ts: [{ anc: [0.5, 0.5], pos: [0.5, 0.5], scaleK: { 0: 0, 0.3: 110, 0.5: 100 } }] }); sel = [c];
playhead = 0.2;
const pop = bAt(0, 0.5);
okRes('pop com exagero: seta da direita', run('da_anchor("1","0.5","1","1")'));
eq('pop: no fim (100%) esta no centro', bAt(0, 0.5), pop);
mid = bAt(0, 0.15); eq('pop: cresce a partir da borda direita', [mid.x1, (mid.y0 + mid.y1) / 2], [pop.x1, (pop.y0 + pop.y1) / 2]);

process.exit(fail ? 1 : 0);
