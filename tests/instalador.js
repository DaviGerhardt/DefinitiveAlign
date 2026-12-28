// Instala uma versao antiga, atualiza pelo atualizador do painel (com um GitHub de mentira) e desinstala.
// Antes: node release/build.js 0.0.9 && node release/build.js      (no Windows, ou no Linux com wine)
// ATENCAO: mexe na instalacao de verdade do DefinitiveAlign. Rode so em maquina de teste (CI) ou no wine.
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto'), cp = require('child_process');
const win = process.platform === 'win32', OUT = path.join(__dirname, '../out');
if (win && !process.env.CI) { console.log('So no CI ou no wine: este teste desinstala o DefinitiveAlign.'); process.exit(1); }
if (!win) { const u = path.join(process.env.WINEPREFIX, 'drive_c/users/root/AppData'); process.env.APPDATA = u + '/Roaming'; process.env.LOCALAPPDATA = u + '/Local'; }
const spawn = cp.spawn, Q = ['/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART'], run = (exe, a) => new Promise((r) => (win ? spawn(exe, a) : spawn('wine', [exe].concat(a), { stdio: 'ignore' })).on('exit', r));
if (!win) cp.spawn = (exe, a, o) => spawn('wine', [exe].concat(a), o);
const reg = (k, v) => { try { const o = cp.execFileSync(win ? 'reg' : 'wine', (win ? [] : ['reg']).concat(['query', k, '/v', v]), { stdio: ['ignore', 'pipe', 'ignore'] }).toString(); return (/REG_SZ\s+(.*?)\s*$/m.exec(o) || [])[1] || ''; } catch (e) { return ''; } };
let bad = 0; const ok = (c, t, x) => { if (!c) bad++; console.log((c ? '  ok  ' : 'FALHA ') + t + (x !== undefined ? '  [' + x + ']' : '')); }, err = async (p) => { try { await p; return ''; } catch (e) { return e.message; } };
const EXT = path.join(process.env.APPDATA, 'Adobe/CEP/extensions/DefinitiveAlign'), UN = path.join(process.env.LOCALAPPDATA, 'Programs/DefinitiveAlign'), KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\{4FB6641E-FDC9-4949-A47C-170C690B0A0C}_is1';
const files = fs.readdirSync(OUT).map((f) => /^DefinitiveAlign-Setup-v([\d.]+)\.exe$/.exec(f)).filter(Boolean).sort((a, b) => a[1].localeCompare(b[1], 'en', { numeric: true })), OLD = files[0], NEW = files[files.length - 1];
(async () => {
  // ajustes do painel: atualizar mantem, desinstalar tira
  const DATA = path.join(process.env.APPDATA, 'DefinitiveAlign'), cfg = path.join(DATA, 'config.json'), MINE = '{"useTransform":false}';
  fs.mkdirSync(DATA, { recursive: true }); fs.writeFileSync(cfg, MINE); const intact = () => fs.readFileSync(cfg, 'utf8') === MINE;
  // quem veio do .bat antigo: pasta copiada, sem registro no Windows, com um arquivo que nao existe mais
  fs.mkdirSync(path.join(EXT, 'js'), { recursive: true }); fs.writeFileSync(path.join(EXT, 'js/velho.js'), '');
  ok(await run(path.join(OUT, OLD[0]), Q) === 0, 'instala a versao antiga por cima do .bat', OLD[1]);
  ok(!fs.existsSync(path.join(EXT, 'js/velho.js')) && fs.existsSync(path.join(EXT, 'index.html')) && fs.existsSync(path.join(EXT, '.debug')), 'arquivos no lugar');
  ok(['9', '11', '12', '16'].every((v) => reg('HKCU\\Software\\Adobe\\CSXS.' + v, 'PlayerDebugMode') === '1'), 'plugin liberado no Premiere');
  ok(reg(KEY, 'DisplayVersion') === OLD[1], 'aparece nos Aplicativos do Windows', reg(KEY, 'DisplayName') + ' ' + reg(KEY, 'DisplayVersion'));

  const exe = fs.readFileSync(path.join(OUT, NEW[0])); let sha = 'sha256:' + crypto.createHash('sha256').update(exe).digest('hex'), limit = false;
  const srv = http.createServer((q, r) => {
    const me = 'http://127.0.0.1:' + srv.address().port;
    if (q.url === '/releases') { if (limit) { r.writeHead(403); return r.end(); } const rel = (v, a) => ({ tag_name: 'v' + v, body: 'Novidade da versao ' + v + '\r\n\r\n### Como instalar\nblá', assets: a }); return r.end(JSON.stringify([rel('9.9.9', []), rel(NEW[1], [{ name: NEW[0], size: exe.length, digest: sha, browser_download_url: me + '/d/v' + NEW[1] + '/' + NEW[0] }]), rel(OLD[1], [])])); }
    if (q.url.startsWith('/latest.json')) return r.end(JSON.stringify({ version: NEW[1], notes: 'x' }));
    if (q.url === '/d/v' + NEW[1] + '/' + NEW[0]) { r.writeHead(200, { 'content-length': exe.length }); return r.end(exe); }
    r.writeHead(404); r.end();
  }); await new Promise((r) => srv.listen(0, r)); const me = 'http://127.0.0.1:' + srv.address().port;
  global.window = { require, addEventListener() {}, __adobe_cep__: { getSystemPath: (k) => 'file://' + (win ? '/' : '') + (k === 'extension' ? EXT : process.env.APPDATA).replace(/\\/g, '/'), evalScript() {}, registerKeyEventsInterest() {} } }; global.document = { addEventListener() {} }; global.location = { pathname: '/x' };
  require(path.join(EXT, 'js/core.js')); require(path.join(EXT, 'js/updater.js')); const FP = window.FP, U = FP.updater; U.api = me + '/releases'; U.json = me + '/latest.json'; U.from = me + '/d/';
  ok(FP.version === OLD[1], 'painel aberto na versao antiga', FP.version);
  let n = await U.check(); ok(n && n.version === NEW[1] && n.notes === 'Novidade da versao ' + NEW[1], 'acha a versao nova (e ignora uma sem instalador)', n && n.version);
  ok(/não confere/.test(await err(U.apply(Object.assign({}, n, { asset: Object.assign({}, n.asset, { sha256: 'a'.repeat(64) }) }), () => {}))) && U.onDisk() === OLD[1], 'arquivo adulterado: nao instala');
  ok(/inesperado/.test(await err(U.apply(Object.assign({}, n, { asset: Object.assign({}, n.asset, { url: 'http://exemplo.com/x.exe' }) }), () => {}))), 'endereco estranho: nao baixa');
  limit = true; n = await U.check(); ok(n && n.version === NEW[1], 'GitHub com limite: usa o latest.json');
  const S = []; await U.apply(n, (t) => S.push(t)); ok(U.onDisk() === NEW[1], 'atualiza com o painel aberto, sem reabrir o Premiere', S[0] + ' > ' + S[S.length - 1]);
  ok(reg(KEY, 'DisplayVersion') === NEW[1], 'Windows mostra a versao nova', reg(KEY, 'DisplayVersion'));
  ok(!fs.readdirSync(path.join(FP.paths.temp, 'atualizar')).length, 'instalador baixado sai da pasta temporaria');
  ok(intact(), 'atualizar mantem os ajustes');
  const un = fs.readdirSync(UN).find((f) => /^unins\d+\.exe$/.test(f)); await run(path.join(UN, un), Q); for (let i = 0; i < 40 && fs.existsSync(EXT); i++) await new Promise((r) => setTimeout(r, 250));
  ok(!fs.existsSync(EXT) && !reg(KEY, 'DisplayVersion'), 'desinstala'); ok(!fs.existsSync(DATA), 'nao deixa ajustes nem registro para tras');
  srv.close(); console.log(bad ? bad + ' FALHAS' : 'TUDO OK'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error('PAROU:', e); process.exit(2); });
