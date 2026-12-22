/* =====================================================
   Red flag report · Google Sheet sync
   Saves every imported week, client row and follow-up to the KWC Google
   Sheet (the same Apps Script that KWC Hub uses), so the report looks the
   same on every browser and device. Access needs the Apps Script URL and a
   passcode: the Hub's APP_PIN, or a red-flag-only REDFLAG_PIN for sharing.
   This browser keeps a copy so the page opens instantly and works offline.
   Loaded before redflag.js; uses its helpers at run time.
   ===================================================== */
'use strict';

const RCFG = 'kwc_rf_cfg';            // { api, pin } for this page only
const PEND = 'kwc_rf_pending_v1';     // writes not yet saved to the Sheet
const MIG = 'kwc_rf_sheet_migrated';  // first connect: copy this browser's weeks up
const LINK = 'kwc_rf_api';            // Sheet link that came from a share link

/* a share link looks like …/redflag/#connect=<Apps Script URL>: remember the link, then tidy the address bar */
(function takeShareLink() {
  const m = location.hash.match(/^#connect=(.+)$/);
  if (!m) return;
  try { const api = decodeURIComponent(m[1]); if (/^https:\/\/script\.google(usercontent)?\.com\//.test(api)) localStorage.setItem(LINK, api); } catch (e) { }
  history.replaceState(null, '', location.pathname + '#/overview');
})();
const knownLink = () => { const c = conn(); return (c && c.api) || localStorage.getItem(LINK) || ''; };
const isViewer = () => { const c = conn(); return !!(c && c.role === 'redflag'); };
function applyRole() { document.body.classList.toggle('viewer', isViewer()); }
const CLIENT_COLS = ['id', 'weekStart', 'memberId', 'name', 'groups', 'options', 'from', 'to', 'auto', 'lastVisit', 'visits', 'cat', 'vtype', 'lastOpt', 'expiry', 'phone', 'email', 'notes', 'updated'];

function conn() {
  const own = readJSON(RCFG, null);
  if (own && own.api && own.pin) return own;
  const hub = readJSON('kwc_cfg', {});
  return hub.api && hub.pin ? { api: hub.api, pin: hub.pin, hub: true, role: 'full' } : null;
}
async function rfApi(action, payload) {
  const c = conn();
  if (!c) throw new Error('Not connected');
  const res = await fetch(c.api, { method: 'POST', body: JSON.stringify(Object.assign({ action, pin: c.pin, user: c.user || '' }, payload || {})) });
  let j; try { j = await res.json(); } catch (e) { throw new Error('The Google Sheet did not answer. Check the link'); }
  if (!j.ok) throw new Error(j.error || 'Request failed');
  return j.data;
}

/* ---------- row <-> object ---------- */
const nowIso = () => new Date().toISOString();
const clientRow = (w, c) => ({
  id: w + '|' + ckey(c), weekStart: w, memberId: c.id, name: c.name, groups: c.groups.join('; '), options: c.options.join('; '),
  from: c.from, to: c.to, auto: c.auto ? 'Yes' : 'No', lastVisit: c.lastVisit, visits: String(c.visits || 0), cat: c.cat, vtype: c.vtype,
  lastOpt: c.lastOpt, expiry: c.expiry, phone: c.phone, email: c.email, notes: c.notes, updated: nowIso(),
});
const splitList = v => String(v || '').split(/\s*;\s*/).filter(Boolean);
const clientFromRow = r => ({
  id: r.memberId || '', name: r.name || '', groups: splitList(r.groups), options: splitList(r.options), from: r.from || '', to: r.to || '',
  auto: r.auto === 'Yes', lastVisit: r.lastVisit || '', visits: Number(r.visits) || 0, cat: r.cat || '', vtype: r.vtype || '',
  lastOpt: r.lastOpt || '', expiry: r.expiry || '', phone: r.phone || '', email: r.email || '', notes: r.notes || '',
});
const weekRow = rep => ({ id: rep.week.start, weekStart: rep.week.start, weekEnd: rep.week.end, file: rep.file, importedAt: rep.importedAt, total: String(rep.total || 0), groups: JSON.stringify(rep.groups || {}), clients: String(rep.clients.length), updated: nowIso() });
const followRow = (w, key, name, f) => ({ id: w + '|' + key, weekStart: w, client: key, name, sms: f.sms || '', email: f.email || '', call: f.call || '', done: f.removed ? 'Removed ' + f.removed : f.done ? 'Yes' : '', outcome: f.outcome || '', note: f.note || '', updated: f.at || nowIso() });

/* ---------- write queue (survives reloads and going offline) ---------- */
const Sync = {
  state: 'local', err: '', busy: false, sheet: '', gen: 0,
  list: () => readJSON(PEND, []),
  set: l => writeJSON(PEND, l),
  add(ops) { this.gen++; if (!conn()) return; this.set(this.list().concat(ops)); this.flush(); },
  async flush() {
    if (this.busy || !conn()) return false;
    this.busy = true; this.state = 'saving'; renderSync();
    try {
      let l = this.list();
      while (l.length) {
        const op = l[0];
        try { await rfApi(op.action, op.payload); }
        catch (e) { this.state = 'error'; this.err = String(e.message || e).replace(/\.$/, ''); renderSync(); return false; }
        l = this.list(); l.shift(); this.set(l);
      }
      this.state = 'ok'; this.err = ''; renderSync();
      return true;
    } finally { this.busy = false; }
  },
};
const chunk = (a, n) => { const o = []; for (let i = 0; i < a.length; i += n) o.push(a.slice(i, i + n)); return o; };
function opsForWeek(rep, oldIds) {
  const w = rep.week.start, ops = [];
  if (oldIds && oldIds.length) ops.push({ action: 'removeMany', payload: { table: 'rfclients', ids: oldIds } });
  ops.push({ action: 'upsertMany', payload: { table: 'rfweeks', rows: [weekRow(rep)] } });
  chunk(rep.clients.map(c => clientRow(w, c)), 150).forEach(rows => ops.push({ action: 'upsertMany', payload: { table: 'rfclients', rows } }));
  return ops;
}
function opsForFollow(w, map) {
  const rows = Object.entries(map || {}).map(([k, f]) => {
    const c = S.reports[w] && S.reports[w].clients.find(x => ckey(x) === k);
    return followRow(w, k, c ? c.name : '', f);
  });
  return chunk(rows, 150).map(rows => ({ action: 'upsertMany', payload: { table: 'rffollow', rows } }));
}

/* hooks called by redflag.js */
function syncWeek(rep, oldClients) { Sync.add(opsForWeek(rep, (oldClients || []).map(c => rep.week.start + '|' + ckey(c)))); }
function syncFollow(w, c) { Sync.add([{ action: 'upsertMany', payload: { table: 'rffollow', rows: [followRow(w, c.key, c.name, S.follow[w][c.key])] } }]); }
function syncDeleteWeek(w, clients, follow) {
  Sync.add([
    { action: 'removeMany', payload: { table: 'rfclients', ids: clients.map(c => w + '|' + ckey(c)) } },
    { action: 'removeMany', payload: { table: 'rffollow', ids: Object.keys(follow || {}).map(k => w + '|' + k) } },
    { action: 'remove', payload: { table: 'rfweeks', id: w } },
  ]);
}

/* ---------- read everything from the Sheet ---------- */
async function pullSheet(quiet) {
  if (!conn()) { Sync.state = 'local'; renderSync(); return; }
  if (Sync.busy) return;
  if (Sync.list().length && !(await Sync.flush())) return;       // keep local changes until they're saved
  if (!quiet) { Sync.state = 'loading'; renderSync(); }
  try {
    const gen = Sync.gen;
    const [wk, cl, fo] = await Promise.all(['rfweeks', 'rfclients', 'rffollow'].map(t => rfApi('list', { table: t })));
    if ((!localStorage.getItem(MIG) || (!wk.length && Object.keys(S.reports).length)) && !isViewer()) {   // first time, or an empty Sheet: copy this browser's weeks up instead of wiping them
      localStorage.setItem(MIG, nowIso());
      const have = new Set(wk.map(r => r.id)), ops = [];
      Object.values(S.reports).filter(r => !have.has(r.week.start)).forEach(r => ops.push(...opsForWeek(r)));
      Object.keys(S.follow).filter(w => S.reports[w] && !have.has(w)).forEach(w => ops.push(...opsForFollow(w, S.follow[w])));
      if (ops.length) { toast('Copying the weeks saved in this browser to the Google Sheet…'); Sync.add(ops); await Sync.flush(); return pullSheet(true); }
    }
    if (gen !== Sync.gen || Sync.list().length) { Sync.state = 'ok'; renderSync(); return; }   // changed while loading: keep local, the next refresh picks it up
    const reports = {}, follow = {};
    wk.forEach(r => {
      if (!r.weekStart) return;
      let groups = {}; try { groups = JSON.parse(r.groups || '{}'); } catch (e) { }
      reports[r.weekStart] = { week: { start: r.weekStart, end: r.weekEnd || addDays(r.weekStart, 6) }, file: r.file || '', importedAt: r.importedAt || '', total: Number(r.total) || 0, groups, clients: [] };
    });
    cl.forEach(r => { if (reports[r.weekStart]) reports[r.weekStart].clients.push(clientFromRow(r)); });
    fo.forEach(r => {
      if (!r.weekStart || !r.client) return;
      (follow[r.weekStart] = follow[r.weekStart] || {})[r.client] = { sms: r.sms || null, email: r.email || null, call: r.call || null, done: r.done === 'Yes', removed: /^Removed /.test(r.done || '') ? r.done.slice(8) : null, outcome: r.outcome || '', note: r.note || '', at: r.updated || '' };
    });
    const changed = JSON.stringify([reports, follow]) !== JSON.stringify([stripE(S.reports), S.follow]);
    S.reports = reports; S.follow = follow;
    writeJSON(RKEY, S.reports); writeJSON(FKEY, S.follow);
    Sync.state = 'ok'; Sync.err = '';
    if (changed && !typing()) { const k = openKey(); render(); if (k) openClient(k); }
  } catch (e) { Sync.state = 'error'; Sync.err = String(e.message || e).replace(/\.$/, ''); }
  renderSync();
}
const stripE = o => JSON.parse(JSON.stringify(o, (k, v) => (['key', 'status', 'days', 'streak', 'isNew'].includes(k) ? undefined : v)));
const typing = () => { const a = document.activeElement; return a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName); };
function openKey() { return $('#drawer').classList.contains('on') ? $('#drawer').dataset.key : null; }

/* ---------- status pill in the top bar ---------- */
function renderSync() {
  const el = $('#syncPill'); if (!el) return;
  const c = conn(), st = !c ? 'local' : Sync.state;
  const T = { local: ['This browser only', 'Not connected to the Google Sheet. Open History to connect.'], loading: ['Loading…', 'Reading the Google Sheet'], saving: ['Saving…', 'Saving to the Google Sheet'], ok: ['Synced', 'Saved to the Google Sheet. Same data on every device.'], error: ['Not saved', (Sync.err || 'Could not reach the Google Sheet') + '. Changes are kept in this browser and will save when it reconnects.'] };
  el.className = 'sync-pill ' + st; el.innerHTML = `<i></i>${T[st][0]}`; el.dataset.tip = T[st][1];
}

/* ---------- connect / disconnect ---------- */
function syncCard() {
  const c = conn();
  if (!c) return `<div class="card"><h3>Sync &amp; sharing</h3><p class="small muted">Right now everything is saved in <b>this browser only</b>. Connect to the KWC Google Sheet to see the same reports, ticks and notes on any device, and to share the report.</p>${connectForm()}
    <div class="share"><span class="lbl">Share the report</span><p class="small muted">Connect above first, with the Google Sheet link (the Apps Script link ending in /exec, in KWC Hub → Settings) and your KWC Hub PIN. The <b>Copy share link</b> button then shows here.</p>
      <button class="btn sm" disabled style="opacity:.5;cursor:not-allowed">${ICON.copy} Copy share link</button></div></div>`;
  const status = Sync.state === 'error' ? `<b style="color:var(--bad)">Can't reach the Google Sheet:</b> ${esc(Sync.err)}.` : '<b style="color:var(--ok)">Connected.</b>';
  if (c.role === 'redflag') return `<div class="card"><h3>Sync</h3><p class="small muted">${status} You're logged in as <b>${esc(c.user || 'guest')}</b>. You see the same report as the KWC team, and your follow-up ticks and notes are shared with them.</p>
    <div class="row2"><button class="btn sm" onclick="pullSheet()">Refresh now</button><button class="btn sm ghost" onclick="disconnectSheet()">Log out</button></div></div>`;
  return `<div class="card"><h3>Sync &amp; sharing</h3><p class="small muted">${status} Reports, contacted ticks and notes are saved to the KWC Google Sheet${c.hub ? ' (using the KWC Hub connection)' : ''}, so they look the same on every browser and device.</p>
    <div class="row2"><button class="btn sm" onclick="pullSheet()">Refresh now</button>${c.hub ? '' : '<button class="btn sm ghost" onclick="disconnectSheet()">Disconnect this browser</button>'}</div>
    <div class="share"><span class="lbl">Share the report</span>
      <p class="small muted">Send this link with the red flag username and passcode. They see only the red flag report, synced with yours, and can tick follow-ups. They can't upload or delete weeks, or open anything else in KWC Hub.</p>
      <button class="btn sm navy" onclick="copyShareLink()">${ICON.copy} Copy share link</button></div></div>`;
}
function copyShareLink() {
  const c = conn(); if (!c) return;
  const url = location.origin + location.pathname + '#connect=' + encodeURIComponent(c.api);
  copyToClipboard(url).then(() => toast('Share link copied. Send it with the username and passcode.'), () => showCopyBox(url));
}
function connectForm(big) {
  const link = knownLink();
  return `<div class="connect ${big ? 'big' : ''}">
    ${link ? '' : `<label class="lbl" for="cApi">Google Sheet link</label><input class="input" id="cApi" placeholder="https://script.google.com/macros/s/…/exec" autocomplete="off">`}
    <label class="lbl" for="cUser">Username${big ? '' : ' <span class="muted" style="text-transform:none;letter-spacing:0;font-weight:400">(leave blank if you use the KWC Hub PIN)</span>'}</label><input class="input" id="cUser" autocomplete="username">
    <label class="lbl" for="cPin">Passcode</label><input class="input" id="cPin" type="password" autocomplete="current-password" onkeydown="if(event.key==='Enter')connectSheet()">
    <button class="btn navy" onclick="connectSheet()">${link ? 'Log in' : 'Connect'}</button></div>`;
}
function loginView() {
  return `<div class="empty"><div class="card login">
    <div class="mark" style="margin:0 auto 14px">KWC</div>
    <h2>Red Flag Report</h2><p class="muted">Kilmore Wellness Centre · log in to see this week's report</p>
    ${connectForm(true)}</div></div>`;
}
async function connectSheet() {
  const api = $('#cApi') ? $('#cApi').value.trim() : knownLink(), pin = $('#cPin').value, user = ($('#cUser') ? $('#cUser').value : '').trim();
  if (!/^https:\/\/script\.google(usercontent)?\.com\//.test(api)) { toast('Paste the Google Sheet link that ends in /exec'); return; }
  if (!pin) { toast('Enter the passcode'); return; }
  writeJSON(RCFG, { api, pin, user });
  let info;
  try { info = await rfApi('ping'); }
  catch (e) { localStorage.removeItem(RCFG); toast(/pin/i.test(e.message) ? 'Wrong username or passcode' : e.message); return; }
  writeJSON(RCFG, { api, pin, user, role: (info && info.role) || 'full' });
  localStorage.setItem(LINK, api);
  applyRole();
  toast(isViewer() ? 'Logged in. Loading the report…' : 'Connected. Loading the reports…');
  await pullSheet();
  render();
}
function disconnectSheet() {
  if (!confirm(isViewer() ? 'Log out? The report is removed from this browser.' : 'Disconnect this browser from the Google Sheet and remove the reports saved in it? The Google Sheet keeps everything.')) return;
  [RCFG, RKEY, FKEY, PEND, MIG].forEach(k => localStorage.removeItem(k));
  S.reports = {}; S.follow = {}; S.week = null; Sync.state = 'local'; applyRole();
  location.hash = '#/overview'; render(); renderSync();
}

/* refresh when the tab comes back into view, and every 2 minutes while open */
document.addEventListener('visibilitychange', () => { if (!document.hidden) pullSheet(true); });
setInterval(() => { if (!document.hidden) pullSheet(true); }, 120000);
