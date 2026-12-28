// DefinitiveAlign - by revmpt
// Painel: botoes de anchor e align, menu, desfazer e aviso de atualizacao.
(function () {
  'use strict';
  const FP = window.FP;
  const $ = function (id) { return document.getElementById(id); };
  const GITHUB = 'https://github.com/' + FP.updater.REPO;

  // ---------- rodape ----------
  let msgTimer = null;
  // O rodape so mostra erro e aviso (e a resposta de "Procurar atualizacao"); sem nada a dizer,
  // fica so o Desfazer. Mensagens que nao sao fixas somem sozinhas.
  function status(text, kind, sticky) {
    $('msg').textContent = text || '';
    $('msg').title = '';
    $('msg').className = 'msg' + (kind === 'err' ? ' err' : '');
    $('dot').className = 'dot' + (kind ? ' ' + kind : '');
    $('dot').hidden = !text;
    clearTimeout(msgTimer);
    if (text && !sticky) msgTimer = setTimeout(refreshInfo, kind === 'warn' ? 8000 : 4000);
  }
  function clearStatus() { status(''); }
  // Transform abaixo de efeitos que desenham fora da imagem (Drop Shadow, Turbulent Displace...):
  // a conta erra e a imagem pula. O script nao muda a ordem dos efeitos: pede para a pessoa.
  function orderWarn(parts, sticky) {
    const above = (parts[3] || '').split(';').filter(Boolean);
    if (!above.length) return false;
    status('Coloque o Transform em 1º na lista de efeitos', 'warn', sticky);
    $('msg').title = 'O Transform está abaixo de: ' + above.join(', ') + '. Assim o Premiere desenha o Transform ' +
      'numa tela maior e a imagem pode pular. Arraste o Transform para o topo dos efeitos no Effect Controls.';
    return true;
  }
  function plural(n, a, b) { return n + ' ' + (n === 1 ? a : b); }

  async function refreshInfo() {
    const r = await FP.host('da_info');
    if (!r.ok) { clearStatus(); return; }
    const parts = r.value.split('|');
    const n = Number(parts[0]) || 0;
    if (n && orderWarn(parts, true)) return;
    clearStatus();
  }

  async function refreshUndo() {
    const r = await FP.host('da_canUndo');
    $('btnUndo').disabled = !(r.ok && r.value);
  }

  function markLast(container, btn) {
    container.querySelectorAll('button').forEach(function (b) { b.classList.toggle('last', b === btn); });
  }

  let busy = false;
  async function run(fn, args, okText, btn, container) {
    if (busy) return;
    busy = true;
    document.body.style.cursor = 'progress';
    try {
      const r = await FP.host(fn, args);
      if (r.ok) {
        const parts = r.value.split('|');
        const n = Number(parts[0]) || 0, guessed = Number(parts[1]) || 0;
        const warns = (parts[2] || '').split(';').filter(Boolean);
        markLast(container, btn);
        FP.log(fn, args.join(','), '->', r.value);
        if (orderWarn(parts, false)) return;
        if (warns.length) {
          // efeito que mexe na imagem e o plugin nao sabe calcular
          status(warns.join(', ') + ' pode deslocar o resultado', 'warn');
          $('msg').title = 'O efeito ' + warns.join(', ') + ' mexe na imagem e o DefinitiveAlign não sabe calcular ele.';
        } else if (guessed) {
          status('Texto/gráfico: tamanho aproximado', 'warn');
          $('msg').title = 'O Premiere não informa o tamanho da caixa de texto: o alinhamento usa o quadro da sequência.';
        } else {
          clearStatus();   // deu certo: nada a dizer
        }
      } else {
        status(r.error, 'err');
        FP.log(fn, args.join(','), 'ERRO', r.error);
      }
    } finally {
      busy = false;
      document.body.style.cursor = '';
      refreshUndo();
    }
  }

  // ---------- anchor ----------
  const NAMES = {
    '0,0': 'canto sup. esquerdo', '0.5,0': 'topo', '1,0': 'canto sup. direito',
    '0,0.5': 'esquerda', '0.5,0.5': 'centro', '1,0.5': 'direita',
    '0,1': 'canto inf. esquerdo', '0.5,1': 'base', '1,1': 'canto inf. direito',
  };
  $('grid').querySelectorAll('button').forEach(function (b) {
    b.addEventListener('click', function (ev) {
      const x = b.dataset.x, y = b.dataset.y;
      const compensate = ev.altKey ? '0' : '1';
      const label = 'Anchor: ' + NAMES[x + ',' + y] + (ev.altKey ? ' (sem compensar)' : '');
      run('da_anchor', [x, y, compensate, FP.config.useTransform ? '1' : '0'], label, b, $('grid'));
    });
  });

  // ---------- align ----------
  const ALIGN_NAMES = {
    left: 'Esquerda', hcenter: 'Centro horizontal', right: 'Direita',
    top: 'Topo', vcenter: 'Centro vertical', bottom: 'Base', center: 'Centro (H + V)',
  };
  $('aligns').querySelectorAll('button').forEach(function (b) {
    b.addEventListener('click', function (ev) {
      const t = FP.config.target;
      let a = b.dataset.a;
      // Shift + clique num dos centros: centraliza nos dois eixos
      if (ev.shiftKey && (a === 'hcenter' || a === 'vcenter')) a = 'center';
      run('da_align', [a, t, FP.config.useTransform ? '1' : '0'], ALIGN_NAMES[a], b, $('aligns'));
    });
  });

  function paintTarget() {
    document.querySelectorAll('.seg button').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.t === FP.config.target));
    });
  }
  document.querySelectorAll('.seg button').forEach(function (b) {
    b.addEventListener('click', function () {
      FP.config.target = b.dataset.t;
      FP.saveConfig();
      paintTarget();
    });
  });

  // ---------- desfazer ----------
  $('btnUndo').addEventListener('click', async function () {
    if (busy) return;
    busy = true;
    try {
      const r = await FP.host('da_undo');
      if (r.ok) {
        clearStatus();
        document.querySelectorAll('.last').forEach(function (b) { b.classList.remove('last'); });
      } else status(r.error, 'err');
    } finally {
      busy = false;
      refreshUndo();
    }
  });

  // ---------- menu ----------
  function paintMenu() {
    $('mTransform').setAttribute('aria-checked', String(!!FP.config.useTransform));
    $('mVersion').textContent = 'v' + FP.version + ' · by revmpt';
  }
  function openMenu(open) {
    $('menu').hidden = !open;
    $('btnMenu').setAttribute('aria-expanded', String(open));
  }
  $('btnMenu').addEventListener('click', function (ev) { ev.stopPropagation(); openMenu($('menu').hidden); });
  document.addEventListener('click', function (ev) { if (!$('menu').contains(ev.target)) openMenu(false); });
  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape') { openMenu(false); $('updModal').hidden = true; }
  });
  $('mTransform').addEventListener('click', function () {
    FP.config.useTransform = !FP.config.useTransform;
    FP.saveConfig();
    paintMenu();
  });
  $('mUpdate').addEventListener('click', function () { openMenu(false); checkUpdate(true); });
  $('mGithub').addEventListener('click', function () { openMenu(false); FP.openUrl(GITHUB); });
  $('mDiag').addEventListener('click', async function () {
    openMenu(false);
    const r = await FP.host('da_diag');
    const text = (r.ok ? r.value : 'ERRO: ' + r.error).replace(/\r?\n/g, '\r\n') +
      '\r\n\r\nPainel v' + FP.version + ' · host.jsx: ' + FP.hostLoad + '\r\n';
    const file = FP.node.path.join(FP.paths.data, 'diagnostico.txt');
    try {
      FP.node.fs.writeFileSync(file, text);
      FP.log('diagnostico salvo em', file);
      copyText(text);
      FP.node.cp.spawn('notepad.exe', [file], { detached: true, stdio: 'ignore' }).unref();
      clearStatus();   // o Bloco de Notas ja abre com o texto (que tambem fica copiado)
    } catch (e) {
      status('Não consegui salvar o diagnóstico: ' + e.message, 'err');
    }
  });
  function copyText(text) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    } catch (e) {}
  }

  // ---------- atualizacao ----------
  let pending = null, updating = false;
  async function checkUpdate(manual) {
    if (manual) status('Procurando atualização…', 'info');
    try {
      const info = await FP.updater.check();
      pending = info;
      const pill = $('updatePill');
      if (info) {
        pill.hidden = false;
        pill.querySelector('span').textContent = 'v' + info.version;
        if (manual) { clearStatus(); openUpdate(); }
      } else {
        pill.hidden = true;
        if (manual) status('Você está na versão mais nova', 'ok');
      }
    } catch (e) {
      if (manual) status('Não consegui verificar (' + e.message + ')', 'err');
      FP.log('atualizacao: falhou', e.message);
    }
  }
  function openUpdate() {
    if (!pending) return;
    $('updTitle').textContent = 'DefinitiveAlign ' + pending.version + ' disponível';
    $('updNotes').textContent = pending.notes || 'Melhorias e correções.';
    $('updProgress').textContent = '';
    $('updProgress').classList.remove('err');
    $('btnUpdNow').disabled = false;
    $('updModal').hidden = false;
  }
  $('updatePill').addEventListener('click', openUpdate);
  $('btnUpdLater').addEventListener('click', function () { $('updModal').hidden = true; });
  $('btnUpdNow').addEventListener('click', async function () {
    const pr = $('updProgress');
    const btn = this;
    btn.disabled = updating = true;
    try {
      const r = await FP.updater.apply(pending, function (t) { pr.textContent = t; });
      if (r.restart) pr.textContent = 'Atualizado! Feche e abra o Premiere para terminar.';
      else { pr.textContent = 'Atualizado! Recarregando…'; setTimeout(function () { location.reload(); }, 700); }
    } catch (e) {
      pr.textContent = 'Não deu: ' + e.message;
      pr.classList.add('err');
      btn.disabled = updating = false;
    }
  });

  // ---------- inicio ----------
  paintTarget();
  paintMenu();
  FP.log('painel aberto, v' + FP.version);
  FP.host('da_ping').then(function (r) {
    FP.log('host.jsx:', FP.hostLoad, '| Premiere', r.ok ? r.value : r.error);
    refreshInfo();
    refreshUndo();
  });
  // a selecao da timeline muda fora do painel: confere quando o mouse volta para ele
  let lastInfo = 0;
  function infoIfStale() {
    if (busy || Date.now() - lastInfo < 800) return;
    lastInfo = Date.now();
    refreshInfo();
  }
  document.documentElement.addEventListener('mouseenter', infoIfStale);
  window.addEventListener('focus', infoIfStale);
  // rodaram o instalador por cima com o painel aberto: carrega a versao nova
  window.addEventListener('focus', function () {
    const v = busy || updating ? '' : FP.updater.onDisk();
    if (v && v !== FP.version) location.reload();
  });

  // atualizacao: ao abrir e a cada 6 h
  FP.updater.clean();
  setTimeout(function () { checkUpdate(false); }, 3000);
  setInterval(function () { checkUpdate(false); }, 6 * 60 * 60 * 1000);
})();
