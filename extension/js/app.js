// DefinitiveAlign - by revmpt
// Painel: botoes de anchor e align, menu, desfazer e aviso de atualizacao.
(function () {
  'use strict';
  const FP = window.FP;
  const $ = function (id) { return document.getElementById(id); };
  const GITHUB = 'https://github.com/' + FP.updater.REPO;

  // ---------- rodape ----------
  let msgTimer = null;
  function status(text, kind, sticky) {
    $('msg').textContent = text;
    $('msg').className = 'msg' + (kind === 'err' ? ' err' : '');
    $('dot').className = 'dot' + (kind ? ' ' + kind : '');
    clearTimeout(msgTimer);
    if (!sticky) msgTimer = setTimeout(refreshInfo, 4000);
  }
  function plural(n, a, b) { return n + ' ' + (n === 1 ? a : b); }

  async function refreshInfo() {
    const r = await FP.host('da_info');
    if (!r.ok) { status('Abra uma sequência no Premiere', '', true); return; }
    const n = Number(r.value.split('|')[0]) || 0;
    if (n) status(plural(n, 'clipe selecionado', 'clipes selecionados'), 'info', true);
    else status('Selecione um clipe na timeline', '', true);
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
        let t = okText + ' · ' + plural(n, 'clipe', 'clipes');
        if (guessed) t += ' (texto/gráfico: tamanho aproximado)';
        status(t, 'ok');
        markLast(container, btn);
        FP.log(fn, args.join(','), '->', r.value);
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
    top: 'Topo', vcenter: 'Centro vertical', bottom: 'Base',
  };
  $('aligns').querySelectorAll('button').forEach(function (b) {
    b.addEventListener('click', function () {
      const a = b.dataset.a, t = FP.config.target;
      run('da_align', [a, t], ALIGN_NAMES[a], b, $('aligns'));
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
        status('Desfeito', 'ok');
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
    $('anchorHint').textContent = FP.config.useTransform ? 'Motion + Transform' : 'Só Motion';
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

  // ---------- atualizacao ----------
  let pending = null;
  async function checkUpdate(manual) {
    if (manual) status('Procurando atualização…', 'info');
    try {
      const info = await FP.updater.check();
      pending = info;
      const pill = $('updatePill');
      if (info) {
        pill.hidden = false;
        pill.querySelector('span').textContent = 'v' + info.version;
        if (manual) openUpdate();
        else status('Nova versão disponível: v' + info.version, 'info');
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
    btn.disabled = true;
    try {
      const r = await FP.updater.apply(pending, function (t) { pr.textContent = t; });
      if (r.restart) pr.textContent = 'Atualizado! Feche e abra o Premiere para terminar.';
      else { pr.textContent = 'Atualizado! Recarregando…'; setTimeout(function () { location.reload(); }, 700); }
    } catch (e) {
      pr.textContent = 'Não deu: ' + e.message;
      pr.classList.add('err');
      btn.disabled = false;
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

  // atualizacao: ao abrir e a cada 6 h
  setTimeout(function () { checkUpdate(false); }, 3000);
  setInterval(function () { checkUpdate(false); }, 6 * 60 * 60 * 1000);
})();
