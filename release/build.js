// Monta out/DefinitiveAlign-Setup-vX.Y.Z.exe com o Inno Setup.
// node release/build.js [versao de teste]   ISCC=<caminho do ISCC.exe>; fora do Windows usa o wine.
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const root = path.join(__dirname, '..'), out = path.join(root, 'out'), src = path.join(out, 'DefinitiveAlign'), win = process.platform === 'win32';
const mf = fs.readFileSync(path.join(root, 'extension/CSXS/manifest.xml'), 'utf8'), one = (re) => (re.exec(mf) || [])[1];
const v = one(/ExtensionBundleVersion="([^"]+)"/), v2 = one(/<Extension Id="com\.revmpt\.definitivealign\.panel" Version="([^"]+)"/), v3 = JSON.parse(fs.readFileSync(path.join(root, 'latest.json'), 'utf8')).version;
if (!v || v !== v2 || v !== v3) throw new Error('versoes diferentes: manifest ' + v + ' / ' + v2 + ', latest.json ' + v3);
const ver = process.argv[2] || v;
fs.rmSync(src, { recursive: true, force: true }); fs.cpSync(path.join(root, 'extension'), src, { recursive: true });
if (ver !== v) fs.writeFileSync(path.join(src, 'CSXS/manifest.xml'), mf.split('"' + v + '"').join('"' + ver + '"'));
let iscc = process.env.ISCC;
if (!iscc && win) iscc = [process.env['ProgramFiles(x86)'], process.env.ProgramFiles].map((d) => path.join(d || '', 'Inno Setup 6', 'ISCC.exe')).find(fs.existsSync);
if (!iscc) throw new Error('Inno Setup nao encontrado');
const w = (p) => (win ? p : 'Z:' + p.replace(/\//g, '\\')), args = ['/DAppVer=' + ver, '/DSrcDir=' + w(src), '/DOutDir=' + w(out), 'DefinitiveAlign.iss'];
execFileSync(win ? iscc : 'wine', win ? args : [iscc].concat(args), { stdio: ['ignore', 'ignore', 'inherit'], cwd: path.join(__dirname, 'setup') });
const exe = path.join(out, 'DefinitiveAlign-Setup-v' + ver + '.exe'); console.log(exe, (fs.statSync(exe).size / 1048576).toFixed(1) + ' MB');
