// Desenha as imagens do instalador (logo parado e animado).
// node release/arte.js [so-previa]   (precisa do Playwright e do ImageMagick)
// A animacao conta o que o plugin faz: o anchor desliza ate o canto com a imagem parada,
// depois a imagem encolhe e da um pop a partir dele.
const { chromium } = require('playwright'), fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const OUT = path.join(__dirname, 'setup'), ANIM = path.join(OUT, 'anim'), TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'arte-')), N = 48;
const conv = (a) => execFileSync('convert', a), n = (x) => +x.toFixed(3);
// area do logo dentro da imagem lateral (o instalador so anima esse pedaco): os mesmos numeros estao no .iss
const BOX = (W, H) => { const s = Math.round(W * 0.8); return { x: Math.round((W - s) / 2), y: Math.round(H * 0.175), s }; };

const A = 25, B = 75, C = 50; // cantos e centro da "imagem" no desenho 100 x 100
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const back = (t) => { const c = 1.9, u = t - 1; return 1 + (c + 1) * u * u * u + c * u * u; };
const seg = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a)));
function pose(t) {
  const k = ease(seg(t, 0.06, 0.26)) - ease(seg(t, 0.78, 0.96));        // 0 = centro, 1 = canto de baixo a esquerda
  const s = 1 - 0.62 * ease(seg(t, 0.32, 0.46)) + 0.62 * (seg(t, 0.46, 0.66) > 0 ? back(seg(t, 0.46, 0.66)) : 0);
  return { ax: C + (A - C) * k, ay: C + (B - C) * k, s, ring: seg(t, 0.5, 0.8) };
}
function logo(p) {
  const g = (k) => `url(#${k})`, tr = `translate(${n(p.ax)} ${n(p.ay)}) scale(${n(p.s)}) translate(${n(-p.ax)} ${n(-p.ay)})`;
  let dots = '';
  for (const y of [A, C, B]) for (const x of [A, C, B]) dots += `<circle cx="${x}" cy="${y}" r="2.300" fill="#fff" fill-opacity=".62"/>`;
  return `<rect x="5" y="9" width="90" height="90" rx="22" fill="${g('S')}"/>` +
    `<rect x="5" y="5" width="90" height="90" rx="21" fill="${g('B')}"/><rect x="5.700" y="5.700" width="88.600" height="88.600" rx="20.400" fill="none" stroke="${g('R')}" stroke-width="1.400"/>` +
    `<rect x="12" y="12" width="76" height="76" rx="15" fill="#07090e"/>` +
    `<rect x="13.500" y="13.500" width="73" height="73" rx="13.600" fill="none" stroke="${g('L')}" stroke-width="6" opacity=".2"/><rect x="13.200" y="13.200" width="73.600" height="73.600" rx="13.900" fill="none" stroke="${g('L')}" stroke-width="2"/>` +
    `<rect x="${A}" y="${A}" width="50" height="50" rx="5" fill="none" stroke="#6fa8ff" stroke-opacity=".38" stroke-width="1" stroke-dasharray="3 2.500"/>` +
    `<g transform="${tr}"><rect x="${A}" y="${A + 2.5}" width="50" height="50" rx="6" fill="#163a86"/><rect x="${A}" y="${A}" width="50" height="50" rx="6" fill="${g('C')}"/><rect x="${A}" y="${A}" width="50" height="50" rx="6" fill="${g('G')}"/><rect x="${A + 0.6}" y="${A + 0.6}" width="48.800" height="48.800" rx="5.500" fill="none" stroke="${g('E')}" stroke-width="1.200"/>${dots}</g>` +
    `<g transform="translate(${n(p.ax)} ${n(p.ay)})"><circle r="11" fill="${g('H')}"/><g stroke="#0b1c44" stroke-opacity=".55" stroke-width="4.400" stroke-linecap="round" fill="none"><circle r="5"/><path d="M0-9v4M0 5v4M-9 0h4M5 0h4"/></g><circle r="5" fill="#2f7bff"/><g stroke="#fff" stroke-width="2.200" stroke-linecap="round" fill="none"><circle r="5"/><path d="M0-9v4M0 5v4M-9 0h4M5 0h4"/></g></g>`;
}
const defs = (() => {
  const L = (k, st, v) => `<linearGradient id="${k}" x1="0" y1="0" x2="${v || 0}" y2="1">${st.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a == null ? '' : ` stop-opacity="${a}"`}/>`).join('')}</linearGradient>`;
  return L('B', [[0, '#59617a'], [0.45, '#2b303e'], [1, '#141720']]) + L('R', [[0, '#fff', 0.6], [0.5, '#fff', 0.06], [1, '#fff', 0.2]]) + L('L', [[0, '#8fd0ff'], [0.5, '#4d94ff'], [1, '#3d6bff']], 1) +
    L('C', [[0, '#7db6ff'], [0.5, '#3d8bff'], [1, '#2a5fe6']], 0.5) + L('E', [[0, '#fff', 0.9], [0.4, '#fff', 0.12], [1, '#fff', 0.25]]) +
    L('S', [[0, '#000', 0], [0.8, '#000', 0.35], [1, '#000', 0.5]]) +
    `<radialGradient id="G" cx=".5" cy="0" r="1"><stop offset="0" stop-color="#fff" stop-opacity=".42"/><stop offset=".55" stop-color="#fff" stop-opacity=".03"/><stop offset="1" stop-color="#000" stop-opacity=".2"/></radialGradient>` +
    `<radialGradient id="H"><stop offset="0" stop-color="#9cc8ff" stop-opacity=".75"/><stop offset="1" stop-color="#3d8bff" stop-opacity="0"/></radialGradient>`;
})();
function art(t, wide) {
  const p = pose(t), r = p.ring, e = r * 15;
  const ring = wide && r > 0 && r < 1 ? `<rect x="${n(5 - e)}" y="${n(5 - e)}" width="${n(90 + 2 * e)}" height="${n(90 + 2 * e)}" rx="${n(21 + e)}" fill="none" stroke="#4d94ff" stroke-width="1.200" opacity="${n(Math.sin(r * Math.PI) * 0.55)}"/>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${wide ? '-16 -16 132 132' : '2 3 96 97'}" width="100%" height="100%"><defs>${defs}</defs>${ring}${logo(p)}</svg>`;
}
const side = (W, H, t) => { const b = BOX(W, H); return `<div style="position:relative;width:${W}px;height:${H}px;background:radial-gradient(circle at 50% 38%,#1a2745,#11151e 58%,#0e1015)"><div style="position:absolute;left:${b.x}px;top:${b.y}px;width:${b.s}px;height:${b.s}px">${art(t, true)}</div><div style="position:absolute;left:0;right:0;top:${H * 0.6}px;text-align:center;color:#f2f4f8;font-weight:700;font-size:${W * 0.104}px;letter-spacing:-.01em">DefinitiveAlign</div><div style="position:absolute;left:0;right:0;top:${H * 0.668}px;text-align:center;color:#98a0b0;font-size:${W * 0.062}px">by revmpt</div></div>`; };
const small = (S, t) => `<div style="width:${S}px;height:${S}px;padding:${S * 0.03}px">${art(t, false)}</div>`;

(async () => {
  const b = await chromium.launch();
  const page = async () => { const pg = await b.newPage(); return async (W, H, body, out, clear) => { await pg.setViewportSize({ width: W, height: H }); await pg.setContent(`<style>*{margin:0;box-sizing:border-box}svg{display:block}body{width:${W}px;height:${H}px;overflow:hidden;font-family:'Segoe UI',Inter,sans-serif}</style>` + body); await pg.screenshot({ path: out, omitBackground: !!clear }); }; };
  const shot = await page(), t = path.join(TMP, 't.png');
  if (process.argv[2]) { // previa: folha com alguns quadros
    const f = [0, 0.2, 0.3, 0.4, 0.46, 0.52, 0.58, 0.7, 0.9];
    await shot(f.length * 200, 383, '<div style="display:flex">' + f.map((x) => side(200, 383, x)).join('') + '</div>', process.argv[2]); await b.close(); return;
  }
  fs.mkdirSync(ANIM, { recursive: true }); fs.readdirSync(ANIM).forEach((f) => /\.bmp$/.test(f) && fs.unlinkSync(path.join(ANIM, f)));
  const bmp = (png, out, extra) => conv([png, '-background', '#1c1c1c', '-flatten'].concat(extra || [], ['-type', 'TrueColor', '-define', 'bmp:format=bmp3', 'BMP3:' + out]));
  for (const [W, H] of [[164, 314], [205, 392], [246, 471], [287, 549], [328, 628], [410, 785]]) { await shot(W, H, side(W, H, 0), t); bmp(t, path.join(OUT, `wizard-${W}.bmp`)); }
  for (const S of [55, 69, 82, 96, 110, 138]) { await shot(S, S, small(S, 0), t, true); bmp(t, path.join(OUT, `small-${S}.bmp`)); }
  await Promise.all([[164, 314, 55], [246, 471, 82], [328, 628, 110]].map(async ([W, H, S]) => {
    const go = await page(), f = path.join(TMP, W + '.png'), q = BOX(W, H);
    for (let i = 0; i < N; i++) {
      const k = String(i).padStart(2, '0');
      await go(W, H, side(W, H, i / N), f); bmp(f, path.join(ANIM, `w${W}-${k}.bmp`), ['-crop', `${q.s}x${q.s}+${q.x}+${q.y}`, '+repage']);
      await go(S, S, small(S, i / N), f, true); bmp(f, path.join(ANIM, `s${S}-${k}.bmp`));
    }
  }));
  const pngs = []; for (const S of [16, 24, 32, 48, 64, 128, 256]) { const f = path.join(TMP, S + '.png'); await shot(S, S, small(S, 0), f, true); pngs.push(f); }
  conv(pngs.concat(path.join(OUT, 'icon.ico')));
  for (const [W, H] of [[164, 314], [246, 471], [328, 628]]) console.log(W, H, JSON.stringify(BOX(W, H)));
  await b.close();
})();
