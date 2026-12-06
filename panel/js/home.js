'use strict';
/* ---- server info (home): from status + pumpkin.toml, not console text ---- */
function renderHomeInfo() {
  const box = $('#homeInfo');
  if (!box) return;
  const st = S.status || {};
  const g = (k) => getPath(S.cfgParsed || {}, k);
  const txt = (v) => (v === undefined || v === null || v === '' ? '\u2014' : String(v));
  const yn = (v) => (v === true ? ['Aktif', 'good'] : v === false ? ['Nonaktif', 'bad'] : ['\u2014', '']);
  const jp = st.ports && st.ports.java;
  const bp = st.ports && st.ports.bedrock;
  const javaOff = g('networking.java.enabled') === false;
  const bedOff = (st.ports && st.ports.bedrockEnabled === false) || g('networking.bedrock.enabled') === false;
  const wl = (g('white_list') === undefined && g('enforce_whitelist') === undefined) ? undefined
    : (g('white_list') === true || g('enforce_whitelist') === true);
  const items = [
    ['Versi', [st.version ? 'v' + st.version : '\u2014', '']],
    ['Max pemain Java', [txt(st.maxPlayers || g('networking.java.max_players')), '']],
    ['Max pemain Bedrock', [txt(g('networking.bedrock.max_players')), '']],
    ['Gamemode', [txt(g('default_gamemode')), '']],
    ['Difficulty', [txt(g('default_difficulty')), '']],
    ['World', [txt(g('default_level_name')), '']],
    ['Seed', [txt((S.worlds && S.worlds.seed) || (st.world && st.world.seed) || g('seed')), ''], true],
    ['Ukuran world', [st.worldMB ? st.worldMB + ' MB' : '\u2014', '']],
    ['Java', javaOff ? ['Nonaktif', 'bad'] : [jp ? 'Port ' + jp : '\u2014', jp ? 'good' : '']],
    ['Bedrock', bedOff ? ['Nonaktif', 'bad'] : [bp ? 'Port ' + bp : '\u2014', bp ? 'good' : '']],
    ['Online mode Java', yn(g('networking.java.online_mode'))],
    ['Online mode Bedrock', yn(g('networking.bedrock.online_mode'))],
    ['Whitelist', yn(wl)],
    ['PvP', yn(g('pvp.enabled'))],
    ['Hardcore', yn(g('hardcore'))],
    ['Nether', yn(g('allow_nether'))],
    ['The End', yn(g('allow_end'))],
    ['View distance Java', [txt(g('networking.java.view_distance')), '']],
    ['Sim distance Java', [txt(g('networking.java.simulation_distance')), '']],
    ['View distance Bedrock', [txt(g('networking.bedrock.view_distance')), '']],
    ['Sim distance Bedrock', [txt(g('networking.bedrock.simulation_distance')), '']],
    ['Spawn protection', [txt(g('spawn_protection')), '']],
    ['OP level', [txt(g('op_permission_level')), '']],
    ['MOTD Java', [txt(st.motd || g('networking.java.motd')), ''], true],
    ['MOTD Bedrock', [txt(g('networking.bedrock.motd')), ''], true]
  ];
  box.innerHTML = items.map((it) =>
    '<div class="info-item' + (it[2] ? ' wide' : '') + '"><span class="ii-k">' + esc(it[0]) + '</span>' +
    '<span class="ii-v ' + it[1][1] + '" title="' + esc(it[1][0]) + '">' + esc(it[1][0]) + '</span></div>'
  ).join('');
}

/* ============================ performance history ============================ */
const PERF_MAX = 60;
const PERF_EVERY = 3000;
const ppText = (s) => (typeof ppT === 'function' ? ppT(s) : s);

/* One sample every 3 s. A stopped server or an offline panel stores nulls so the
   chart shows a gap instead of a fake flat line. */
function perfSample() {
  const st = S.status;
  if (!st) return;
  const fresh = S.online && S.statusAt && (Date.now() - S.statusAt < PERF_EVERY * 3);
  const live = !!(st.running && fresh);
  S.perf.push({ t: Date.now(), cpu: live ? (st.cpu || 0) : null, mem: live ? (st.mem || 0) : null });
  if (S.perf.length > PERF_MAX) S.perf.splice(0, S.perf.length - PERF_MAX);
  renderPerf();
}

function perfStat(arr) {
  if (!arr.length) return null;
  let min = arr[0], max = arr[0], sum = 0;
  arr.forEach((v) => { if (v < min) min = v; if (v > max) max = v; sum += v; });
  return { min: min, max: max, avg: sum / arr.length };
}

function renderPerf() {
  const box = $('#perfChart');
  const rows = $('#perfRows');
  const state = $('#perfState');
  if (!box) return;
  const samples = S.perf || [];
  const cpuVals = [], memVals = [];
  samples.forEach((s) => {
    if (s.cpu !== null && s.cpu !== undefined) cpuVals.push(s.cpu);
    if (s.mem !== null && s.mem !== undefined) memVals.push(s.mem);
  });
  const cs = perfStat(cpuVals), ms = perfStat(memVals);

  /* state chip follows the live status, not the historical peak */
  const running = !!(S.status && S.status.running);
  const cpuNow = running ? (S.status.cpu || 0) : 0;
  const memNow = running ? (S.status.mem || 0) : 0;
  let label = 'Offline', cls = 'off';
  if (running) {
    if (cpuNow > 80 || memNow > 700) { label = 'Kritis'; cls = 'crit'; }
    else if (cpuNow > 60) { label = 'Tinggi'; cls = 'warn'; }
    else { label = 'Normal'; cls = 'ok'; }
  }
  if (state) {
    state.textContent = ppText(label);
    state.className = 'chip perf-state ' + cls;
  }

  if (!cs || !ms) {
    box.innerHTML = '<div class="empty"><div><svg class="ic"><use href="#i-cpu"/></svg>' +
      '<div>' + esc(ppText('Belum ada sampel')) + '</div></div></div>';
    if (rows) rows.innerHTML = '';
    return;
  }

  const W = 320, H = 128, pad = 6;
  const n = samples.length;
  const X = (i) => pad + (i * (W - 2 * pad)) / Math.max(1, n - 1);
  const yCpu = (v) => H - pad - (Math.min(100, Math.max(0, v)) / 100) * (H - 2 * pad);
  const ramMax = Math.max(512, Math.ceil(ms.max / 128) * 128);
  const yRam = (v) => H - pad - (Math.min(ramMax, Math.max(0, v)) / ramMax) * (H - 2 * pad);
  const line = (key, yFn) => {
    let d = '', open = false;
    samples.forEach((s, i) => {
      const v = s[key];
      if (v === null || v === undefined) { open = false; return; }
      d += (open ? 'L' : 'M') + X(i).toFixed(1) + ',' + yFn(v).toFixed(1) + ' ';
      open = true;
    });
    return d;
  };
  const lastValid = (key) => {
    for (let i = samples.length - 1; i >= 0; i--) if (samples[i][key] !== null && samples[i][key] !== undefined) return i;
    return -1;
  };
  const root = getComputedStyle(document.documentElement);
  const A = (S.accent || root.getPropertyValue('--accent').trim() || '#22c55e');
  const B = root.getPropertyValue('--blue').trim() || '#4da3ff';
  const dotC = (key, yFn, color) => {
    const i = lastValid(key);
    if (i < 0) return '';
    return '<circle cx="' + X(i).toFixed(1) + '" cy="' + yFn(samples[i][key]).toFixed(1) + '" r="2.6" fill="' + color + '"/>';
  };
  const grid = [0.25, 0.5, 0.75].map((f) =>
    '<line x1="' + pad + '" y1="' + (pad + f * (H - 2 * pad)).toFixed(1) + '" x2="' + (W - pad) + '" y2="' + (pad + f * (H - 2 * pad)).toFixed(1) + '" stroke="rgba(255,255,255,.06)" stroke-width="1"/>'
  ).join('');
  const threshold = '<line x1="' + pad + '" y1="' + yCpu(80).toFixed(1) + '" x2="' + (W - pad) + '" y2="' + yCpu(80).toFixed(1) + '" stroke="' + B + '" stroke-opacity=".25" stroke-width="1" stroke-dasharray="3 4"/>';

  box.innerHTML =
    '<div class="perf-legend"><span class="cpu"><i></i>CPU 0\u2013100%</span>' +
    '<span class="ram"><i></i>RAM 0\u2013' + ramMax + ' MB</span></div>' +
    '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" height="100%" preserveAspectRatio="none" aria-hidden="true">' +
    grid + threshold +
    '<path d="' + line('cpu', yCpu) + '" fill="none" stroke="' + A + '" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>' +
    '<path d="' + line('mem', yRam) + '" fill="none" stroke="' + B + '" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" opacity=".85"/>' +
    dotC('cpu', yCpu, A) + dotC('mem', yRam, B) +
    '</svg>';

  if (rows) {
    rows.innerHTML =
      '<div class="perf-row"><span class="pk">CPU</span><span class="pv">min ' + Math.round(cs.min) + '% \u00b7 avg ' + Math.round(cs.avg) + '% \u00b7 peak ' + Math.round(cs.max) + '%</span></div>' +
      '<div class="perf-row"><span class="pk">RAM</span><span class="pv">min ' + Math.round(ms.min) + ' MB \u00b7 avg ' + Math.round(ms.avg) + ' MB \u00b7 peak ' + Math.round(ms.max) + ' MB</span></div>';
  }
}

function setDelta(sel, v, unit) {
  const el = $(sel);
  if (!el) return;
  if (v === null || v === undefined || !isFinite(v)) { el.textContent = '\u2014'; el.className = 'hdelta'; return; }
  const n = Math.round(v);
  el.textContent = (n > 0 ? '+' : n < 0 ? '\u2212' : '') + Math.abs(n) + unit;
  el.className = 'hdelta' + (n > 0 ? ' up' : n < 0 ? ' down' : '');
}

function updateNavPlayers() {
  const n = (S.status && S.status.running && S.status.players) ? (S.status.players.count || 0) : 0;
  const txt = n > 99 ? '99+' : String(n);
  ['#navPlayers', '#tabPlayers'].forEach((sel) => {
    const el = $(sel);
    if (!el) return;
    el.hidden = n <= 0;
    el.textContent = txt;
  });
}

function sceneWipe() {
  const w = $('#sceneWipe');
  if (!w) return;
  w.classList.remove('run');
  void w.offsetWidth;
  w.classList.add('run');
}

function setStatus(st) {
  const prev = S.status;
  S.status = st;
  const now = Date.now();
  const dtPrev = S.statusAt ? Math.round((now - S.statusAt) / 1000) : null;
  S.statusAt = now;
  const running = !!st.running;
  const ip = st.ip || '127.0.0.1';
  const jp = (st.ports && st.ports.java) || 25565;
  const bp = (st.ports && st.ports.bedrock) || 19132;

  $('#hero').classList.toggle('on', running);
  $('#heroDot').className = 'dot ' + (running ? 'on' : 'off');
  $('#heroStatus').textContent = running ? 'Server online' : 'Server offline';
  $('#heroSub').textContent = running
    ? (st.managed ? 'Dikelola panel · siap menerima pemain' : 'Berjalan di luar panel · kontrol terbatas')
    : 'Tekan mulai untuk menjalankan server';
  $('#heroVer').textContent = st.version ? 'v' + st.version : 'Pumpkin';

  const bp2 = $('#btnPower');
  bp2.className = 'btn btn-lg ' + (running ? 'btn-danger' : 'btn-primary btn-lg pulse-btn');
  bp2.dataset.action = running ? 'stop' : 'start';
  bp2.innerHTML = '<svg class="ic"><use href="#' + (running ? 'i-stop' : 'i-play') + '"/></svg><span>' + (running ? 'Hentikan server' : 'Mulai server') + '</span>';

  const top = $('#btnPowerTop');
  if (top) {
    top.classList.toggle('on', running);
    top.dataset.action = running ? 'stop' : 'start';
    top.innerHTML = '<svg class="ic"><use href="#' + (running ? 'i-stop' : 'i-power') + '"/></svg>';
    top.title = running ? 'Hentikan server' : 'Mulai server';
    top.setAttribute('aria-label', top.title);
  }

  if (running && st.players) {
    S.players = S.players || {};
    S.players.online = st.players.list || [];
    renderOnlineList();
  }

  $('#hUptime').textContent = running ? fmtDur(uptimeSec()) : '—';
  $('#hPlayers').textContent = running ? (st.players ? st.players.count : 0) : '—';
  $('#hCpu').innerHTML = (running ? (st.cpu || 0) : '—') + ' <small>%</small>';
  $('#hRam').innerHTML = (running ? (st.mem || 0) : '—') + ' <small>MB</small>';

  /* trend deltas + threshold colors (same limits as renderTips) */
  if (prev) {
    const pc = (prev.players && prev.players.count) || 0;
    const cc = (st.players && st.players.count) || 0;
    setDelta('#dPlayers', running ? cc - pc : null, '');
    setDelta('#dCpu', running && prev.running ? (st.cpu || 0) - (prev.cpu || 0) : null, '%');
    setDelta('#dRam', running && prev.running ? (st.mem || 0) - (prev.mem || 0) : null, ' MB');
    setDelta('#dUptime', running && prev.running ? dtPrev : null, ' s');
  } else {
    setDelta('#dPlayers', null);
    setDelta('#dCpu', null);
    setDelta('#dRam', null);
    setDelta('#dUptime', null);
  }
  const cpuNow = running ? (st.cpu || 0) : 0;
  const memNow = running ? (st.mem || 0) : 0;
  const hsCpu = $('#hsCpu'), hsRam = $('#hsRam');
  if (hsCpu) hsCpu.className = 'hstat' + (running ? (cpuNow > 80 ? ' crit' : cpuNow > 60 ? ' warn' : '') : '');
  if (hsRam) hsRam.className = 'hstat' + (running && memNow > 700 ? ' crit' : '');

  const world = $('#sWorld');
  if (world) world.innerHTML = (st.worldMB || 0) + ' <small>MB</small>';
  const worldBar = $('#sWorldBar');
  if (worldBar) worldBar.style.width = Math.min(100, (st.worldMB || 0) / 20) + '%';
  const worldLbl = $('#sWorldLbl');
  if (worldLbl) worldLbl.textContent = st.worldMB ? (st.worldMB + ' MB dipakai world ' + ((st.world && st.world.name) || 'world')) : 'Belum dihitung';

  $('#pillMotd').lastElementChild.textContent = st.motd || 'Tanpa MOTD';
  /* Follow the backend: turning the web panel off from another device (browser)
     must also turn this toggle off. Skipped briefly while a toggle is in flight. */
  S.panelActualHost = st.panelHost || '';
  S.panelActualPort = st.panelPort || 0;
  if (Date.now() > (S.panelSyncUntil || 0) && typeof st.panelOnline === 'boolean' && st.panelOnline !== S.panelOnline) {
    S.panelOnline = st.panelOnline;
    if (typeof syncPanelOnline === 'function') syncPanelOnline();
  }
  renderHostPick(st);
  renderTips(st);
  updateNavPlayers();

  if (!S.perf.length) perfSample();
  else if (prev && prev.running !== running) renderPerf();

  if (S.tab === 'home') paintPageSub();
  paintConn();
  updateHomeLogs();
  $('#backupHint').textContent = st.worldMB ? '~' + st.worldMB + ' MB' : 'tar.gz';
  if (!prev || prev.running !== running) {
    if (prev && prev.running !== running) sceneWipe();
    if (running && !prev) toast('Server berjalan');
    if (!running && prev && prev.running) toast('Server berhenti', 'err');
  }
}

function renderTips(st) {
  const box = $('#homeTips');
  if (!box) return;
  const tips = [];
  const mb = st.worldMB || 0;
  if (!st.running) tips.push(['play', 'Server sedang mati. Tekan Mulai untuk menjalankan Pumpkin.']);
  if (mb > 800) tips.push(['archive', 'World ' + mb + ' MB. Buat backup dan pertimbangkan menghapus region lama.']);
  else if (!mb) tips.push(['archive', 'Ukuran world belum terbaca. Jalankan server sebentar lalu cek lagi.']);
  if ((st.cpu || 0) > 80) tips.push(['cpu', 'CPU tinggi (' + st.cpu + '%). Turunkan view distance atau kurangi plugin.']);
  if ((st.mem || 0) > 700) tips.push(['ram', 'RAM proses ' + st.mem + ' MB. Tutup aplikasi lain bila HP mulai lambat.']);
  if (st.ports && st.ports.bedrockEnabled === false) tips.push(['shield', 'Bedrock nonaktif. Aktifkan di Konfigurasi bila pemain HP ingin ikut.']);
  if (!tips.length) tips.push(['check', 'Semua terlihat normal. Server siap menerima pemain.']);
  box.innerHTML = tips.slice(0, 3).map((t) =>
    '<div class="tip"><svg class="ic"><use href="#i-' + t[0] + '"/></svg><span>' + esc(t[1]) + '</span></div>').join('');
}

/* real-time traffic: 100 ms sample (app + Pumpkin server, not the whole phone) */
const NET_MS = 100;
let netPrev = null, netTimer = null;
const netSession = { rx: 0, tx: 0 };
function fmtRate(v) {
  v = Math.max(0, v || 0);
  if (v >= 1048576) return (v / 1048576).toFixed(2) + ' MB/s';
  if (v >= 1024) return (v / 1024).toFixed(1) + ' KB/s';
  return Math.round(v) + ' B/s';
}
function fmtBytes(v) {
  v = Math.max(0, v || 0);
  if (v >= 1073741824) return (v / 1073741824).toFixed(2) + ' GB';
  if (v >= 1048576) return (v / 1048576).toFixed(1) + ' MB';
  if (v >= 1024) return (v / 1024).toFixed(1) + ' KB';
  return Math.round(v) + ' B';
}
function paintNetRate(rx, tx) {
  if ($('#netDown')) $('#netDown').textContent = fmtRate(rx);
  if ($('#netUp')) $('#netUp').textContent = fmtRate(tx);
  if ($('#netTotal')) $('#netTotal').textContent = '↓ ' + fmtBytes(netSession.rx) + ' · ↑ ' + fmtBytes(netSession.tx);
}
let netBusy = false;
function startNet() {
  if (netTimer) return;
  netTimer = setInterval(async () => {
    if (document.hidden || S.tab !== 'home') { netPrev = null; return; }
    if (netBusy) return;
    netBusy = true;
    try {
      const n = await api('/api/net');
      const now = n.ts || Date.now();
      if (netPrev) {
        const dt = (now - netPrev.ts) / 1000;
        if (dt > 0) {
          const drx = Math.max(0, n.rx - netPrev.rx);
          const dtx = Math.max(0, n.tx - netPrev.tx);
          netSession.rx += drx; netSession.tx += dtx;
          paintNetRate(drx / dt, dtx / dt);
        }
      }
      netPrev = { rx: n.rx, tx: n.tx, ts: now };
    } catch (e) {} finally { netBusy = false; }
  }, NET_MS);
}

/* ============================== logs ============================== */
function logMatches(e) {
  if (S.level !== 'ALL' && (e.level || '') !== S.level) return false;
  if (S.q) {
    const q = S.q.toLowerCase();
    return (e.msg || '').toLowerCase().includes(q) || (e.level || '').toLowerCase().includes(q) || (e.time || '').includes(q);
  }
  return true;
}
function lineHTML(e) {
  const lv = (e.level || '').toLowerCase();
  const srcCls = e.src === 'cmd' ? 'cmd' : e.src === 'panel' ? 'panel' : '';
  const label = e.level || (e.src === 'cmd' ? 'CMD' : e.src === 'panel' ? 'PANEL' : '');
  return '<div class="log-line ' + lv + ' ' + srcCls + '">' +
    '<span class="lt">' + esc(e.time || '') + '</span>' +
    '<span class="lv">' + esc(label) + '</span>' +
    '<span class="lm">' + esc(e.msg || '') + '</span></div>';
}
function logKey(e) {
  if (e.id && e.id > 0) return 'i' + e.id;
  return 'f' + (e.time || '') + '|' + (e.level || '') + '|' + (e.msg || '');
}
function addLog(e) {
  if (e.id && e.id > S.logCursor) S.logCursor = e.id;
  S.logs.push(e);
  if (S.logs.length > 1000) S.logs.splice(0, S.logs.length - 1000);
  if (S.tab === 'console') {
    if (logMatches(e)) appendLogLine(e, true);
  } else {
    if (e.src !== 'file') S.logSeen++;
    updateNavDot();
    updateHomeLogs();
  }
}
function appendLogLine(e, auto) {
  const list = $('#logList');
  if (!list) return;
  const wrap = $('#logWrap');
  const nearBottom = wrap.scrollHeight - wrap.scrollTop - wrap.clientHeight < 90;
  list.insertAdjacentHTML('beforeend', lineHTML(e));
  while (list.children.length > 400) list.removeChild(list.firstElementChild);
  if (S.autoscroll && (nearBottom || auto)) wrap.scrollTop = wrap.scrollHeight;
}
function renderConsole() {
  const list = $('#logList');
  const rows = S.logs.filter(logMatches).slice(-400);
  list.innerHTML = rows.map(lineHTML).join('') ||
    '<div class="empty" style="margin:14px"><svg class="ic"><use href="#i-term"/></svg><div>Tidak ada log yang cocok</div></div>';
  $('#logWrap').scrollTop = $('#logWrap').scrollHeight;
}
function updateHomeLogs() {
  const box = $('#homeAct');
  if (!box) return;
  const rows = S.logs.filter((e) => e.src !== 'file').slice(-3);
  const show = rows.length ? rows : S.logs.slice(-3);
  box.innerHTML = show.length ? show.map((e) => {
    const cls = e.level === 'ERROR' ? ' err' : e.level === 'WARN' ? ' warn' : '';
    return '<div class="act-row' + cls + '"><span class="at">' + esc(e.time || '--:--:--') + '</span>' +
      '<span class="am">' + esc(e.msg || '') + '</span></div>';
  }).join('') : '<div class="act-row"><span class="at">--:--:--</span><span class="am">Belum ada aktivitas.</span></div>';
  const hint = $('#homeActHint');
  if (hint) hint.textContent = S.logs.length ? (S.logs.length + ' baris log di Console') : 'Menunggu aktivitas…';
}
function updateNavDot() {
  const n = S.logSeen || 0;
  const show = S.tab !== 'console' && n > 0;
  const txt = n > 99 ? '99+' : String(n);
  ['#navDot', '#tabDot'].forEach((sel) => {
    const el = $(sel);
    if (!el) return;
    el.hidden = !show;
    el.textContent = txt;
  });
}

