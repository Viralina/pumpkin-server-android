'use strict';
/* ---------- web panel online (experimental) ---------- */
function syncPanelOnline() {
  const on = !!S.panelOnline;
  const lock = $('#netLock');
  if (lock) {
    lock.dataset.ro = on ? '0' : '1';
    lock.querySelectorAll('input,select,button,textarea').forEach((el) => { el.disabled = !on; });
  }
  const tg = $('#panelOnlineToggle');
  if (tg) tg.checked = on;
  const st = $('#panelOnlineState');
  if (st) {
    const raw = on ? 'Nyala' : 'Mati';
    st.__ppSrc = raw;
    st.textContent = (window.ppT && window.ppT(raw)) || raw;
    if (st.firstChild) st.firstChild.__ppSrc = raw;
    /* Small truth check: where the listener really is (loopback vs LAN). */
    st.title = S.panelActualHost ? fmtAddr(S.panelActualHost, S.panelActualPort) : '';
  }
  paintNet();
}
async function setPanelOnline(on) {
  const prev = S.panelOnline;
  /* Status polls may still carry the old value for a moment after the PUT. */
  S.panelSyncUntil = Date.now() + 6000;
  S.panelOnline = on;
  syncPanelOnline();
  if (!on) {
    try {
      await api('/api/settings', { method: 'PUT', body: { panelOnline: false } });
      const port = (S.settings && S.settings.settings && S.settings.settings.port) || 8087;
      if (S.base && !/^http:\/\/(127\.0\.0\.1|localhost|\[::1\]):/.test(S.base)) {
        scheduleRebase('127.0.0.1', port);
      } else {
        toast('Panel web dimatikan');
      }
    }
    catch (e) { S.panelOnline = prev; syncPanelOnline(); toast(e.message, 'err'); }
    return;
  }
  let mode = hostMode();
  let host = '';
  if (mode === 'custom') {
    host = cleanHost(S.hostCustom) || cleanHost($('#setHostCustom').value) ||
      cleanHost(S.settings && S.settings.settings && S.settings.settings.host);
  } else if (mode === 'current') {
    host = familyHost(ipFamily());
  } else {
    host = '127.0.0.1';
  }
  const altHost = familyHost(ipFamily());
  /* Never lock the toggle: empty/stale custom host → use the chosen address family. */
  if (!host) {
    host = altHost; mode = 'current';
    toast('Host custom kosong — memakai IP saat ini');
  } else if (mode === 'custom' && !currentIps(S.status, 'both').some((a) => a.address === host)) {
    host = altHost; mode = 'current';
    toast('Host custom tidak aktif — memakai IP saat ini');
  }
  if (host === '127.0.0.1' || host === 'localhost' || host === '::1') mode = 'localhost';
  const port = Number($('#setPort').value) || (S.settings && S.settings.settings && S.settings.settings.port) || 8087;
  try {
    await api('/api/settings', { method: 'PUT', body: { panelOnline: true, host, port } });
    S.hostMode = mode; LS.set('pp.hostMode', mode);
    if (mode === 'custom') { S.hostCustom = host; LS.set('pp.hostCustom', host); }
    try { S.settings = await api('/api/settings'); } catch (e) {}
    toast('Panel web online di ' + fmtAddr(host, port));
    if (!scheduleRebase(host, port)) {
      try { S.settings = await api('/api/settings'); fillSettings(); } catch (e) {}
    }
  } catch (e) {
    /* The host may be stale: fetch fresh status, then retry once with the current IP. */
    try { const fresh = await api('/api/status'); if (fresh) S.status = fresh; } catch (e2) {}
    const alt = familyHost(ipFamily());
    if (mode === 'custom' && alt && alt !== host && alt !== '127.0.0.1') {
      try {
        await api('/api/settings', { method: 'PUT', body: { panelOnline: true, host: alt, port } });
        S.hostMode = 'current'; LS.set('pp.hostMode', 'current');
        try { S.settings = await api('/api/settings'); } catch (e2) {}
        toast('Host custom tidak aktif — memakai IP saat ini');
        if (!scheduleRebase(alt, port)) {
          try { S.settings = await api('/api/settings'); fillSettings(); } catch (e2) {}
        }
        return;
      } catch (e2) {}
    }
    S.panelOnline = prev; syncPanelOnline(); toast(e.message, 'err');
  }
}
function scheduleRebase(host, port) {
  let hn = host;
  if (host === '0.0.0.0' || host === '::') {
    hn = (location.hostname && location.hostname !== '0.0.0.0') ? location.hostname : '127.0.0.1';
    hn = hn.replace(/^\[|\]$/g, '');
  }
  const next = 'http://' + fmtAddr(hn, port);
  if (next === String(S.base || '').replace(/\/+$/, '')) return false;
  S.base = next;
  LS.set('pp.base', S.base);
  const b = $('#setBase'); if (b) b.value = S.base;
  /* Native panel keeps talking to the in-process API; no page reload needed. */
  if (NATIVE) return true;
  toast('Panel pindah ke ' + S.base + ' — tunggu 2 detik');
  setTimeout(() => { if (S.es) { try { S.es.close(); } catch (e) {} S.es = null; } setOnline(false); bootstrap(); }, 2200);
  return true;
}
function syncHostUi() {
  const mode = hostMode();
  const m = $('#setHostMode');
  if (m && m.value !== mode) m.value = mode;
  const cw = $('#hostCurrentWrap');
  if (cw) cw.hidden = mode !== 'current';
  const uw = $('#hostCustomWrap');
  if (uw) uw.hidden = mode !== 'custom';
  const ci = $('#setHostCustom');
  if (ci && ci !== document.activeElement && ci.value !== S.hostCustom) ci.value = S.hostCustom;
  paintNet();
}
function renderHostPick(st) {
  const sel = $('#setHostPick');
  if (sel) {
    if (sel.dataset.key !== 'family-v1') {
      sel.dataset.key = 'family-v1';
      sel.innerHTML = IP_FAMILY_OPTS;
    }
    sel.value = ipFamily();
  }
  if (window.ppRefreshSelects) ppRefreshSelects();
  syncHostUi();
  applyAddrs();
}

/* ---------- Pumpkin server address (pumpkin.toml) ---------- */
function srvHostFromUi() {
  const m = $('#srvBindMode');
  const mode = m ? m.value : 'localhost';
  if (mode === 'custom') return cleanHost($('#srvBindCustom').value) || '';
  if (mode === 'current') return familyHost(srvFamily());
  return '127.0.0.1';
}
function syncSrvUi() {
  const m = $('#srvBindMode');
  const mode = m ? m.value : 'localhost';
  const pw = $('#srvPickWrap'); if (pw) pw.hidden = mode !== 'current';
  const cw = $('#srvCustomWrap'); if (cw) cw.hidden = mode !== 'custom';
  const rawHost = srvHostFromUi() || '127.0.0.1';
  const host = mode === 'current' ? dialHost(rawHost, S.status) : rawHost;
  const sb = S.serverBind || { java: 25565, bedrock: 19132, bedrockEnabled: true };
  const pv = $('#srvAddrPreview');
  if (pv) {
    const on = sb.bedrockEnabled !== false;
    pv.innerHTML = 'Java <span class="inline-code">' + esc(fmtAddr(host, sb.java || 25565)) + '</span>' +
      (on ? '<br>Bedrock <span class="inline-code">' + esc(fmtAddr(host, sb.bedrock || 19132)) + '</span>' : '');
  }
}
function renderServerBind() {
  const sb = S.serverBind;
  if (!sb) return;
  const mode = S.srvMode || bindModeOf(sb.host);
  const sel = $('#srvBindMode');
  if (sel && !S.srvEditing && sel.value !== mode) sel.value = mode;
  const pick = $('#srvBindPick');
  if (pick) {
    if (pick.dataset.key !== 'family-v1') {
      pick.dataset.key = 'family-v1';
      pick.innerHTML = IP_FAMILY_OPTS;
    }
    if (!S.srvEditing) pick.value = srvFamily();
  }
  const ci = $('#srvBindCustom');
  if (ci && !S.srvEditing && ci !== document.activeElement) ci.value = mode === 'custom' ? sb.host : (S.srvCustom || '');
  if (window.ppRefreshSelects) ppRefreshSelects();
  syncSrvUi();
}
function loadServerBind() {
  if (!S.cfgParsed || !Object.keys(S.cfgParsed).length) return;
  const j = splitAddr(getPath(S.cfgParsed, 'networking.java.address'), 25565);
  const b = splitAddr(getPath(S.cfgParsed, 'networking.bedrock.nethernet.address'), 19132);
  const be = getPath(S.cfgParsed, 'networking.bedrock.enabled');
  S.serverBind = { host: j.host, java: j.port, bedrock: b.port, bedrockEnabled: be !== false };
  /* Mode always follows pumpkin.toml, not a previously saved choice. */
  if (!S.srvEditing) {
    S.srvMode = bindModeOf(j.host);
    if (S.srvMode === 'current') {
      if (j.host === '0.0.0.0') S.srvFamily = 'ipv4';
      else if (j.host === '::') {
        if (S.srvFamily !== 'ipv6' && S.srvFamily !== 'both') S.srvFamily = 'both';
      } else S.srvFamily = j.host.indexOf(':') >= 0 ? 'ipv6' : 'ipv4';
      LS.set('pp.srvFamily', S.srvFamily);
    }
  }
  renderServerBind();
  applyAddrs();
  if (S.tab === 'home') paintPageSub();
}
async function saveServerBind() {
  const m = $('#srvBindMode');
  const mode = m ? m.value : 'localhost';
  const host = srvHostFromUi();
  if (!host) { toast('Isi IP custom dulu', 'err'); return; }
  const sb = S.serverBind;
  if (!sb) { toast('Muat konfigurasi dulu', 'err'); return; }
  const patch = [
    { key: 'networking.java.address', value: fmtAddr(host, sb.java || 25565) },
    { key: 'networking.bedrock.nethernet.address', value: fmtAddr(host, sb.bedrock || 19132) }
  ];
  await withBusy($('#btnSaveSrv'), async () => {
    try {
      await api('/api/config', { method: 'PUT', body: { patch } });
      S.srvMode = mode;
      if (mode === 'custom') {
        S.srvCustom = cleanHost($('#srvBindCustom').value); LS.set('pp.srvCustom', S.srvCustom);
      }
      S.srvEditing = false;
      try {
        const c = await api('/api/config');
        S.cfgToml = c.toml || ''; S.cfgParsed = parseToml(S.cfgToml);
        S.cfgOriginal = JSON.parse(JSON.stringify(S.cfgParsed));
        fillConfig();
        loadServerBind();
      } catch (e) {}
      toast('Alamat server disimpan — restart server agar berlaku');
    } catch (e) { toast(e.message, 'err'); }
  });
}

