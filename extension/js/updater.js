// DefinitiveAlign - by revmpt
// Atualizacao pelos Releases do GitHub: procura a versao mais nova, baixa o
// instalador, confere (tamanho + SHA-256 informado pelo GitHub) e roda ele em silencio.
// Nunca instala sem a pessoa clicar em "Atualizar agora". Pode com o Premiere aberto.
(function () {
  'use strict';
  const FP = window.FP;
  const { fs, path, cp } = FP.node;
  const crypto = FP.node.require('crypto');

  const REPO = 'DaviGerhardt/DefinitiveAlign';
  const U = FP.updater = {
    api: 'https://api.github.com/repos/' + REPO + '/releases?per_page=10',
    json: 'https://raw.githubusercontent.com/' + REPO + '/main/latest.json',
    from: 'https://github.com/' + REPO + '/releases/download/',
  };

  function cmp(a, b) {
    const pa = String(a).replace(/^v/, '').split('.').map(Number);
    const pb = String(b).replace(/^v/, '').split('.').map(Number);
    for (let i = 0; i < 3; i++) {
      const d = (pa[i] || 0) - (pb[i] || 0);
      if (d) return d > 0 ? 1 : -1;
    }
    return 0;
  }
  const get = function (url) { return FP.request(url, { headers: { 'User-Agent': 'DefinitiveAlign', 'Accept': 'application/vnd.github+json' }, timeout: 15000 }); };

  // -> null (em dia) ou { version, notes, asset: { url, size, sha256, name } }
  async function check() {
    const res = await get(U.api); let best = null;
    if (res.status === 200) {
      JSON.parse(res.body.toString('utf8')).forEach(function (r) {
        const v = String(r.tag_name || '').replace(/^v/, ''), a = (r.assets || []).find(function (x) { return x.name === 'DefinitiveAlign-Setup-v' + v + '.exe'; });
        if (r.draft || !a || !/^\d+\.\d+\.\d+$/.test(v) || (best && cmp(v, best.version) <= 0)) return;
        const sha = /^sha256:([a-f0-9]{64})$/i.exec(a.digest || '');
        best = { version: v, notes: String(r.body || '').replace(/\r/g, '').split(/\n### /)[0].trim(), asset: { url: a.browser_download_url, size: a.size, sha256: sha ? sha[1].toLowerCase() : null, name: a.name } };
      });
    } else if (res.status === 403 || res.status === 429) {
      // o GitHub limita essa consulta por hora: ai vale o latest.json, que nao tem esse limite
      const j = await get(U.json + '?t=' + Date.now()); if (j.status !== 200) throw new Error('GitHub respondeu ' + j.status);
      const o = JSON.parse(j.body.toString('utf8')), v = String(o.version || ''), name = 'DefinitiveAlign-Setup-v' + v + '.exe';
      if (/^\d+\.\d+\.\d+$/.test(v)) best = { version: v, notes: String(o.notes || ''), asset: { url: U.from + 'v' + v + '/' + name, size: 0, sha256: null, name: name } };
    } else if (res.status !== 404) throw new Error('GitHub respondeu ' + res.status);
    return best && cmp(best.version, FP.version) > 0 ? best : null;
  }

  // versao que esta no disco agora (muda quando o instalador roda com o painel aberto)
  const manifest = function () { try { return fs.readFileSync(path.join(FP.paths.extension, 'CSXS', 'manifest.xml'), 'utf8'); } catch (e) { return ''; } };
  function onDisk() { const m = /ExtensionBundleVersion="([^"]+)"/.exec(manifest()); return m ? m[1] : ''; }
  // o Premiere so le o manifest ao abrir: se ele mudou alem da versao, precisa reabrir
  const shape = function () { return manifest().replace(/Version="[^"]*"/g, ''); };
  const dir = path.join(FP.paths.temp, 'atualizar');
  function clean() { try { fs.readdirSync(dir).forEach(function (f) { if (/^DefinitiveAlign-Setup-v[\d.]+\.exe(\.part)?$/.test(f)) try { fs.unlinkSync(path.join(dir, f)); } catch (e) {} }); } catch (e) {} }

  // onStatus(texto, 0..1). So resolve quando a versao nova esta no disco, com { restart: bool }.
  async function apply(info, onStatus) {
    const a = info.asset;
    if (a.url.indexOf(U.from) !== 0) throw new Error('endereço inesperado');
    FP.mkdirp(dir); clean(); const file = path.join(dir, a.name);
    onStatus('Baixando…', 0);
    try { await FP.download(a.url, file, function (got, total) { if (total) onStatus('Baixando… ' + Math.round(got * 100 / total) + '%', got / total); }); }
    catch (e) { if (/HTTP 404/.test(e.message)) throw new Error('a versão ainda está sendo preparada, tente em alguns minutos'); throw e; }
    const buf = fs.readFileSync(file);
    if (a.size && buf.length !== a.size) throw new Error('o download veio incompleto');
    if (buf.length < 100000 || buf[0] !== 77 || buf[1] !== 90) throw new Error('o arquivo baixado não é o instalador');
    if (a.sha256 && crypto.createHash('sha256').update(buf).digest('hex') !== a.sha256) throw new Error('o arquivo não confere com o do GitHub');
    const before = shape();
    onStatus('Instalando…', 1);
    await new Promise(function (resolve, reject) {
      let p; const no = function () { reject(new Error('não consegui abrir o instalador')); };
      try { p = cp.spawn(file, ['/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART'], { stdio: 'ignore', windowsHide: true }); } catch (e) { no(); return; }
      const t = setTimeout(function () { reject(new Error('a instalação demorou demais')); }, 120000);
      p.on('error', function () { clearTimeout(t); no(); });
      p.on('exit', function (c) { clearTimeout(t); if (c === 0) resolve(); else reject(new Error('a instalação não terminou (código ' + c + ')')); });
    });
    if (onDisk() !== info.version) throw new Error('a instalação não terminou');
    clean();
    return { restart: shape() !== before };
  }

  Object.assign(U, { REPO: REPO, check: check, apply: apply, cmp: cmp, onDisk: onDisk, clean: clean });
})();
