/* =====================================================
   KWC Hub · Kilmore Wellness Centre
   Knowledge base · SOPs · Accounts · SOD/EOD · Tracker
   -----------------------------------------------------
   Data lives in ONE of two places:
   • Browser mode (default): saved in this browser only.
   • Google Sheet mode: connect your Apps Script URL + PIN
     in Settings. Nothing private is stored in GitHub.
   ===================================================== */
'use strict';

/* ================= CONFIG ================= */
const CFG_KEY = 'kwc_cfg', DB_KEY = 'kwc_db';
const TABLES = ['kb', 'sops', 'replies', 'accounts', 'tasks', 'logs', 'fees', 'feerules', 'attendance', 'visits'];
const DEFAULTS = {
  studio: 'Kilmore Wellness Centre', me: 'Renzel', manager: '', managerEmail: '',
  tz: 'Australia/Melbourne', shift: '2:00–6:00 PM', api: '', pin: '',
};
const KB_CATS = ['Team & Roles', 'Systems & Access', 'Offers & Pricing', 'Policies', 'Leads & Pipeline', 'Retention', 'Drive & Files', 'Finance', 'Other'];
const SOP_CATS = ['Daily', 'Leads & Pipeline', 'Fees & Billing', 'Retention', 'Finance', 'Reports', 'Admin'];
const TASK_CATS = ['Leads & Pipeline', 'Fees & Billing', 'Retention', 'Finance', 'Reports', 'Drive & Files', 'Admin', 'Other'];
const CHANNELS = ['SMS', 'Email', 'Mindbody', 'Instagram DM', 'Facebook', 'Google review', 'WhatsApp', 'Other'];

let cfg = Object.assign({}, DEFAULTS, recall(CFG_KEY) || {});
const DB = { kb: [], sops: [], replies: [], accounts: [], tasks: [], logs: [], fees: [], feerules: [], attendance: [], visits: [] };
const UI = {
  route: 'home', id: null,
  q: { kb: '', sops: '', accounts: '' }, cat: { kb: 'All', sops: 'All' },
  secrets: {}, showPw: false, loginStage: 0, fill: {}, ticks: {},
  day: null, taskView: 'day', msg: '', msgType: '',
  trk: null, trkSel: null, trkView: 'cal', trkFilter: 'all', trkQ: '',
};

/* ================= UTILS ================= */
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const jsq = s => esc(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
const linkify = s => esc(s).replace(/(https?:\/\/[^\s<]+)/g, u => `<a href="${u}" target="_blank" rel="noopener">${u.length > 60 ? u.slice(0, 57) + '…' : u}</a>`);
const href = u => !u ? '' : (/^https?:/i.test(u) ? u : 'https://' + u);
const bool = v => v === true || v === 'true' || v === 'TRUE';
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const initials = s => String(s || '?').replace(/[^A-Za-z0-9 ]/g, '').split(' ').filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?';
const pad2 = n => (n < 10 ? '0' : '') + n;
const ymd = d => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
const parseYmd = s => { const p = String(s).split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); };
const addDays = (s, n) => { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d); };
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
function store(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
function recall(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
function today() {
  try { return new Intl.DateTimeFormat('en-CA', { timeZone: cfg.tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); }
  catch (e) { return ymd(new Date()); }
}
function hourNow() {
  try { return +new Intl.DateTimeFormat('en-GB', { timeZone: cfg.tz, hour: '2-digit', hour12: false }).format(new Date()) % 24; }
  catch (e) { return new Date().getHours(); }
}
const longDate = s => parseYmd(s).toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const shortDate = s => s ? parseYmd(s).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' }) : '—';
const dmy = s => { const p = String(s || '').split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : s; };
const timeOf = iso => { try { return new Date(iso).toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit', timeZone: cfg.tz }); } catch (e) { return ''; } };

function toast(m) { const t = $('toast'); t.textContent = m; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 2400); }
function copyText(text, label, btn) {
  const done = ok => {
    toast(ok ? (label || 'Text') + ' copied' : 'Copy blocked. Try again.');
    if (ok && btn) { const h = btn.innerHTML; btn.classList.add('copied'); btn.innerHTML = I.check + ' Copied'; setTimeout(() => { btn.classList.remove('copied'); btn.innerHTML = h; }, 1400); }
  };
  if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text).then(() => done(true)).catch(() => done(legacyCopy(text)));
  done(legacyCopy(text));
}
function legacyCopy(text) {
  try { const ta = document.createElement('textarea'); ta.value = text; ta.style.cssText = 'position:fixed;top:-1000px;opacity:0'; document.body.appendChild(ta); ta.select(); const ok = document.execCommand('copy'); ta.remove(); return ok; } catch (e) { return false; }
}

/* ---------- modal ---------- */
function openModal(html, width) {
  const root = $('modalRoot');
  root.innerHTML = `<div class="modal" id="modal"><div class="box" style="${width ? 'max-width:' + width + 'px' : ''}">${html}</div></div>`;
  $('modal').addEventListener('mousedown', e => { if (e.target.id === 'modal') closeModal(); });
  const f = root.querySelector('input,textarea,select'); if (f) setTimeout(() => f.focus(), 40);
}
function closeModal() { $('modalRoot').innerHTML = ''; }
function confirmBox(title, text, ok) {
  return new Promise(res => {
    openModal(`<h2 style="font-size:21px">${esc(title)}</h2><div class="muted" style="white-space:pre-line;margin-top:8px">${esc(text)}</div>
      <div class="row" style="justify-content:flex-end;margin-top:20px"><button class="btn" id="cfNo">Cancel</button><button class="btn primary" id="cfOk">${esc(ok || 'Delete')}</button></div>`, 440);
    $('cfOk').onclick = () => { closeModal(); res(true); };
    $('cfNo').onclick = () => { closeModal(); res(false); };
  });
}
const modalHead = t => `<div class="row between nowrap"><h2>${esc(t)}</h2><button class="icon" onclick="closeModal()">${I.x}</button></div>`;
const modalFoot = (save, label) => `<div class="row" style="justify-content:flex-end;margin-top:20px"><button class="btn" onclick="closeModal()">Cancel</button><button class="btn primary" onclick="${save}">${label || 'Save'}</button></div>`;

/* ================= ICONS ================= */
const sv = (d, w) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w || 2}" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const I = {
  check: sv('<path d="M5 12l5 5L20 7"/>', 3), plus: sv('<path d="M12 5v14M5 12h14"/>', 2.4), x: sv('<path d="M6 6l12 12M18 6L6 18"/>', 2.2),
  pin: sv('<path d="M12 17v5M9 3h6l-1 6 4 4H6l4-4z"/>'), edit: sv('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>'),
  trash: sv('<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>'), copy: sv('<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>'),
  eye: sv('<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
  eyeOff: sv('<path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.2M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6"/>'),
  search: sv('<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>'), play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>',
  ext: sv('<path d="M14 4h6v6M20 4l-9 9M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/>'),
  left: sv('<path d="M15 6l-6 6 6 6"/>', 2.2), right: sv('<path d="M9 6l6 6-6 6"/>', 2.2), up: sv('<path d="M6 15l6-6 6 6"/>', 2.2), down: sv('<path d="M6 9l6 6 6-6"/>', 2.2),
  list: sv('<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>'), note: sv('<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/>'),
  book: sv('<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/>'),
  q: sv('<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 17h.01"/>'),
  key: sv('<circle cx="8" cy="15" r="4"/><path d="M10.8 12.2L20 3M17 6l3 3"/>'), mail: sv('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>'),
  login: sv('<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3"/>'), info: sv('<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>'),
  shield: sv('<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>'), chat: sv('<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>'),
  send: sv('<path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4z"/>'), wa: sv('<path d="M3 21l1.7-5A9 9 0 1 1 8 19.3z"/>'),
  sun: sv('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
  moon: sv('<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>'), cal: sv('<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/>'),
  tasks: sv('<path d="M9 11l3 3 8-8"/><path d="M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9"/>'), down2: sv('<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>'),
  grid: sv('<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>'),
  move: sv('<path d="M5 12h14M13 6l6 6-6 6"/>'),
};

/* ================= DATA STORE ================= */
async function api(action, payload) {
  const res = await fetch(cfg.api, { method: 'POST', body: JSON.stringify(Object.assign({ action, pin: cfg.pin }, payload || {})) });
  let j; try { j = await res.json(); } catch (e) { throw new Error('The Google Sheet did not answer. Check the Apps Script URL in Settings.'); }
  if (!j.ok) throw new Error(j.error || 'Request failed');
  return j.data;
}
const isSheet = () => !!(cfg.api && cfg.pin);

function normalise(t, r) {
  r = Object.assign({}, r);
  if ('pinned' in r) r.pinned = bool(r.pinned);
  if ('verified' in r) r.verified = bool(r.verified);
  if (t === 'accounts') r.hasPassword = isSheet() ? bool(r.hasPassword) : !!r.password;
  return r;
}

/* ---------- Google Sheet sync safety net ----------
   If a save to the Sheet fails, NOTHING on screen is thrown away: the change is
   queued in this browser (kwc_pending), shown in a banner, and retried.
   Fee and attendance rows are also shadowed here, so columns an older Code.gs
   doesn't have yet are not lost on reload. */
const PEND_KEY = 'kwc_pending', SHADOW_KEY = 'kwc_shadow', SHADOWED = ['fees', 'attendance'];
const Sync = {
  list: () => recall(PEND_KEY) || [],
  set: l => store(PEND_KEY, l),
  err: () => recall('kwc_syncerr') || '',
  oldScript: false,
  async send(op) {
    if (op.op === 'upsertMany') return api('upsertMany', { table: op.table, rows: op.rows });
    if (op.op === 'remove') return api('remove', { table: op.table, id: op.id });
    if (op.op === 'removeMany') {
      try { return await api('removeMany', { table: op.table, ids: op.ids }); }
      catch (e) {   // older Code.gs: delete one at a time
        if (!/unknown action/i.test(e.message || '')) throw e;
        for (const id of op.ids) await api('remove', { table: op.table, id });
      }
    }
  },
  async save(op) {
    if (this.list().length) { this.set(this.list().concat([op])); return this.flush(true); }   // keep the order
    try { await this.send(op); } catch (e) { this.set(this.list().concat([op])); this.fail(e); }
  },
  async flush(quiet) {
    const l = this.list();
    while (l.length) {
      try { await this.send(l[0]); l.shift(); this.set(l); }
      catch (e) { this.fail(e, quiet); return false; }
    }
    store('kwc_syncerr', '');
    return true;
  },
  fail(e, quiet) {
    store('kwc_syncerr', (e && e.message) || String(e));
    if (!quiet) toast('Not saved to the Google Sheet yet. Your changes are kept here. ' + this.err());
    const b = document.getElementById('syncBanner'); if (b) b.outerHTML = syncBanner();
    else { const m = document.querySelector('#main .inner'); if (m) m.insertAdjacentHTML('afterbegin', syncBanner()); }
  },
  apply() {   // put queued changes back on top of what the Sheet returned
    this.list().forEach(op => {
      if (!DB[op.table]) return;
      if (op.op === 'upsertMany') op.rows.forEach(r => { const i = DB[op.table].findIndex(x => x.id === r.id); const n = normalise(op.table, r); if (i >= 0) DB[op.table][i] = Object.assign({}, DB[op.table][i], n); else DB[op.table].push(n); });
      if (op.op === 'remove') DB[op.table] = DB[op.table].filter(x => x.id !== op.id);
      if (op.op === 'removeMany') { const s = new Set(op.ids); DB[op.table] = DB[op.table].filter(x => !s.has(x.id)); }
    });
  },
  shadow(t, rows) { if (!SHADOWED.includes(t)) return; const s = recall(SHADOW_KEY) || {}; s[t] = s[t] || {}; rows.forEach(r => { s[t][r.id] = r; }); store(SHADOW_KEY, s); },
  unshadow(t, id) { const s = recall(SHADOW_KEY) || {}; if (s[t] && s[t][id]) { delete s[t][id]; store(SHADOW_KEY, s); } },
  mergeShadow() {
    const s = recall(SHADOW_KEY) || {};
    this.oldScript = DB.fees.length > 0 && DB.fees.every(r => !('source' in r));
    SHADOWED.forEach(t => (DB[t] || []).forEach(r => { const x = s[t] && s[t][r.id]; if (x) Object.keys(x).forEach(k => { if (r[k] === undefined || r[k] === '') r[k] = x[k]; }); }));
  },
};
async function retrySync(btn) {
  if (btn) { btn.disabled = true; btn.textContent = 'Saving…'; }
  const ok = await Sync.flush(true);
  toast(ok ? 'Saved to the Google Sheet' : 'Still not saved: ' + Sync.err());
  render();
}
function syncBanner() {
  const n = Sync.list().length;
  if (!isSheet() || (!n && !Sync.oldScript)) return '<span id="syncBanner"></span>';
  const err = Sync.err(), script = /unknown table|unknown action|column|appsscript|doPost/i.test(err) || Sync.oldScript;
  return `<div class="banner" id="syncBanner" style="border-left-color:var(--bad);background:var(--badSoft)">${I.info.replace('<svg', '<svg style="width:18px;flex:none;color:var(--bad)"')}
    <div style="flex:1">${n ? `<b>${n} change${n === 1 ? '' : 's'} not saved to the Google Sheet yet.</b> They're kept safely in this browser and nothing has been lost.${err ? `<div class="small" style="margin-top:4px">Google Sheet said: <i>${esc(err)}</i></div>` : ''}` : '<b>Your Google Sheet script is an older version.</b> Some fee details are only being kept in this browser.'}
      ${script ? '<div class="small" style="margin-top:4px">Fix: open Apps Script, paste the latest <b>Code.gs</b> from GitHub, then <b>Deploy → Manage deployments → Edit → New version → Deploy</b>. Then click Retry.</div>' : ''}</div>
    ${n ? '<button class="btn sm primary" onclick="retrySync(this)">Retry</button>' : ''}</div>`;
}

const Store = {
  async load() {
    if (isSheet()) {
      const d = await api('listAll');
      TABLES.forEach(t => DB[t] = (d[t] || []).map(r => normalise(t, r)));
      Sync.mergeShadow();
      Sync.apply();
      if (Sync.list().length) Sync.flush(true).then(ok => { if (ok) { toast('Earlier changes saved to the Google Sheet'); render(); } });
    } else {
      const d = recall(DB_KEY);
      if (!d) seed();
      else TABLES.forEach(t => DB[t] = (d[t] || []).map(r => normalise(t, r)));
    }
  },
  saveLocal() { if (!isSheet()) store(DB_KEY, DB); },
  /* optimistic: update the screen first, then save */
  async upsert(t, row) {
    row = Object.assign({}, row);
    if (!row.id) row.id = uid();
    row.updated = new Date().toISOString();
    const list = DB[t], i = list.findIndex(x => x.id === row.id);
    const local = normalise(t, row);
    if (t === 'accounts') {
      const prev = i >= 0 ? list[i] : {};
      if (row.password === '__KEEP__') { local.password = prev.password; local.hasPassword = prev.hasPassword; }
      else local.hasPassword = !!row.password;
      if (isSheet()) { delete local.password; if (row.password !== '__KEEP__') UI.secrets[row.id] = row.password; }
    }
    if (i >= 0) list[i] = Object.assign({}, list[i], local); else list.push(local);
    if (isSheet()) {
      if (t === 'accounts') { try { await api('upsert', { table: t, row }); } catch (e) { toast('Account not saved to the Google Sheet: ' + (e.message || e) + '. Try again.'); } }
      else { Sync.shadow(t, [row]); await Sync.save({ op: 'upsertMany', table: t, rows: [row] }); }
    }
    else this.saveLocal();
    return list.find(x => x.id === row.id);
  },
  async upsertMany(t, rows) {
    const now = new Date().toISOString();
    rows = rows.map(r => Object.assign({}, r, { id: r.id || uid(), updated: now }));
    rows.forEach(r => { const i = DB[t].findIndex(x => x.id === r.id); const n = normalise(t, r); if (isSheet()) delete n.password; if (i >= 0) DB[t][i] = n; else DB[t].push(n); });
    if (isSheet()) {
      if (t === 'accounts') { try { await api('upsertMany', { table: t, rows }); } catch (e) { toast('Accounts not saved to the Google Sheet: ' + (e.message || e)); } }
      else { Sync.shadow(t, rows); await Sync.save({ op: 'upsertMany', table: t, rows }); }
    }
    else this.saveLocal();
    return rows;
  },
  async remove(t, id) {
    DB[t] = DB[t].filter(x => x.id !== id);
    if (isSheet()) { Sync.unshadow(t, id); await Sync.save({ op: 'remove', table: t, id }); }
    else this.saveLocal();
  },
  async removeMany(t, ids) {
    if (!ids.length) return;
    const s = new Set(ids);
    DB[t] = DB[t].filter(x => !s.has(x.id));
    if (isSheet()) { ids.forEach(id => Sync.unshadow(t, id)); await Sync.save({ op: 'removeMany', table: t, ids }); }
    else this.saveLocal();
  },
  async secret(id) {
    if (UI.secrets[id] !== undefined) return UI.secrets[id];
    if (isSheet()) UI.secrets[id] = await api('secret', { id });
    else { const a = DB.accounts.find(x => x.id === id); UI.secrets[id] = (a && a.password) || ''; }
    return UI.secrets[id];
  },
};
/* kept for older callers: never reloads (that used to wipe unsaved work) */
function saveFailed(e) { Sync.fail(e); }

/* Generic starter content, shown the first time the app opens in browser mode.
   KWC's own content is NOT stored here (this repo is public). Load it with
   Settings → Restore from backup, using your private starter-content file. */
function seed() {
  const now = new Date().toISOString(), t = today();
  DB.kb = [{ id: uid(), title: 'Welcome to KWC Hub', category: 'Other', pinned: true, link: '', updated: now,
    body: '## Get started\n- Load your studio content: **Settings → Restore from backup** and choose your private starter-content file\n- Connect your Google Sheet in **Settings** so your data is backed up and works on every device\n\n## Where things live\n- Knowledge: quick answers, policies, prices and contacts\n- SOPs: step-by-step procedures with saved replies\n- Accounts: studio logins\n- SOD / EOD: today\'s tasks and your start and end of day messages\n- Tracker: calendar history of every day\n\nDelete this article any time.' }];
  DB.sops = [{ id: uid(), title: 'Example SOP', category: 'Admin', pinned: false, loom: '', updated: now,
    steps: 'Write one step per line\nTap a step to tick it off while you work\nAdd a Loom link and notes on the right', notes: 'Edit or delete this example.' }];
  DB.replies = []; DB.accounts = []; DB.logs = [];
  DB.tasks = [{ id: uid(), date: t, task: 'Load KWC content (Settings → Restore from backup)', category: 'Admin', priority: 'High', dueDate: t, status: 'Pending', notes: '', completedAt: '', createdAt: now, updated: now }];
  store(DB_KEY, DB);
}

/* ================= ROUTER ================= */
function parseHash() {
  const p = location.hash.replace(/^#\/?/, '').split('/');
  UI.route = ['home', 'kb', 'sops', 'accounts', 'tasks', 'tracker', 'attendance', 'fees', 'settings'].includes(p[0]) ? p[0] : 'home';
  UI.id = p[1] ? decodeURIComponent(p[1]) : null;
}
window.addEventListener('hashchange', () => { parseHash(); UI.showPw = false; UI.loginStage = 0; render(true); });
const go = h => { if (location.hash === h) { parseHash(); render(true); } else location.hash = h; };

function render(scrollTop) {
  document.querySelectorAll('.rbtn[data-r]').forEach(b => b.classList.toggle('active', b.dataset.r === UI.route));
  const withSide = ['kb', 'sops', 'accounts'].includes(UI.route);
  $('app').classList.toggle('full', !withSide);
  $('app').classList.toggle('show-main', !!UI.id);
  const r = UI.route;
  if (r === 'home') renderHome();
  else if (r === 'kb') { renderKbSide(); renderKbMain(); }
  else if (r === 'sops') { renderSopSide(); renderSopMain(); }
  else if (r === 'accounts') { renderAccSide(); renderAccMain(); }
  else if (r === 'tasks') renderTasks();
  else if (r === 'tracker') renderTracker();
  else if (r === 'attendance') renderAttendance();
  else if (r === 'fees') renderFees();
  else if (r === 'settings') renderSettings();
  if (scrollTop) $('main').scrollTop = 0;
}
const backBtn = (h, label) => `<a class="btn soft sm back" href="${h}" style="margin-bottom:10px">${I.left} ${label}</a>`;
const modeBanner = () => isSheet() ? syncBanner() : `<div class="banner">${I.info.replace('<svg', '<svg style="width:18px;flex:none;color:var(--tanDk)"')}<div style="flex:1"><b>Saving in this browser only.</b> Connect your Google Sheet so your data is backed up and works on every device.</div><a class="btn sm" href="#/settings">Connect</a></div>`;

/* ================= HOME ================= */
function renderHome() {
  const t = today(), h = hourNow();
  const part = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  const todays = DB.tasks.filter(x => x.date === t), done = todays.filter(x => x.status === 'Completed');
  const overdue = openTasks().filter(x => x.dueDate && x.dueDate < t);
  const sod = DB.logs.find(l => l.date === t && l.type === 'SOD'), eod = DB.logs.find(l => l.date === t && l.type === 'EOD');
  const pinned = [...DB.sops.filter(s => s.pinned).map(s => ({ h: '#/sops/' + s.id, t: s.title, m: 'SOP · ' + s.category })),
                  ...DB.kb.filter(s => s.pinned).map(s => ({ h: '#/kb/' + s.id, t: s.title, m: 'Knowledge · ' + s.category }))];
  $('main').innerHTML = `<div class="inner">
    ${modeBanner()}
    <div class="hero">
      <div class="eyebrow">${esc(cfg.studio)}</div>
      <h1>${part}, <em>${esc(cfg.me || 'there')}</em></h1>
      <div class="sub">${esc(longDate(t))}. One day at a time, done well.</div>
      <div class="stats">
        <div><b>${done.length}/${todays.length}</b><span>Tasks today</span></div>
        <div><b>${overdue.length}</b><span>Overdue</span></div>
        <div><b>${sod ? '✓' : '–'}</b><span>SOD sent</span></div>
        <div><b>${eod ? '✓' : '–'}</b><span>EOD sent</span></div>
      </div>
      <div class="row" style="margin-top:18px">
        <a class="btn tan" href="#/tasks" onclick="UI.day=today()">${I.sun} Start of day</a>
        <a class="btn" href="#/tasks" onclick="UI.day=today()">${I.moon} End of day</a>
        <button class="btn" onclick="openTaskModal()">${I.plus} Add task</button>
      </div>
    </div>

    <div class="card mb" style="overflow:visible">
      <h3>${I.search} What do you need?</h3>
      <div class="kbsearch">${I.search}<input class="input" id="homeQ" placeholder="Search knowledge, SOPs and accounts… e.g. pipeline, cleaning, Mindbody" autocomplete="off"><div class="results" id="homeRes"></div></div>
    </div>

    <div class="grid g4 mb">
      ${kpi('Knowledge', DB.kb.length, 'articles', I.q, '#/kb')}
      ${kpi('SOPs', DB.sops.length, DB.sops.filter(s => !s.loom).length + ' without a video', I.book, '#/sops')}
      ${kpi('Accounts', DB.accounts.length, DB.accounts.filter(a => a.verified).length + ' verified', I.key, '#/accounts')}
      ${kpi('Days tracked', new Set(DB.tasks.map(x => x.date)).size, DB.logs.length + ' SOD/EOD saved', I.cal, '#/tracker')}
    </div>

    <div class="grid g-main">
      <div class="card">
        <div class="row between"><h3>${I.tasks} Today's tasks</h3><a class="small" href="#/tasks" onclick="UI.day=today()">Open SOD / EOD ${I.right.replace('<svg', '<svg style="width:12px;vertical-align:-2px"')}</a></div>
        <div class="bar"><i style="width:${todays.length ? Math.round(done.length / todays.length * 100) : 0}%"></i></div>
        <div style="margin-top:6px">${todays.length ? todays.sort(sortTasks).map(x => taskRow(x, true)).join('') : '<div class="empty" style="margin-top:8px">No tasks for today yet. <a href="#" onclick="openTaskModal();return false">Add one</a>.</div>'}</div>
      </div>
      <div class="card">
        <h3>${I.pin} Pinned</h3>
        <div style="margin-top:6px">${pinned.length ? pinned.map(p => `<a class="li" href="${p.h}"><span class="dot on"></span><div style="flex:1;min-width:0"><div class="t b">${esc(p.t)}</div><div class="small muted">${esc(p.m)}</div></div>${I.right.replace('<svg', '<svg style="width:16px;color:var(--muted)"')}</a>`).join('') : '<div class="empty" style="margin-top:8px">Pin the SOPs and articles you use most.</div>'}</div>
      </div>
    </div>
  </div>`;
  const q = $('homeQ'), res = $('homeRes');
  q.oninput = () => {
    const s = q.value.trim().toLowerCase();
    if (!s) { res.classList.remove('show'); return; }
    const hits = [
      ...DB.kb.filter(a => (a.title + ' ' + a.body + ' ' + a.category).toLowerCase().includes(s)).map(a => ({ h: '#/kb/' + a.id, t: a.title, m: 'Knowledge · ' + a.category })),
      ...DB.sops.filter(a => (a.title + ' ' + a.steps + ' ' + a.notes + ' ' + a.category).toLowerCase().includes(s)).map(a => ({ h: '#/sops/' + a.id, t: a.title, m: 'SOP · ' + a.category })),
      ...DB.accounts.filter(a => (a.platform + ' ' + a.username + ' ' + a.url).toLowerCase().includes(s)).map(a => ({ h: '#/accounts/' + a.id, t: a.platform, m: 'Account · ' + (a.username || '') })),
    ].slice(0, 10);
    res.innerHTML = hits.length ? hits.map(x => `<a href="${x.h}"><b style="font-weight:600">${esc(x.t)}</b><div class="small muted">${esc(x.m)}</div></a>`).join('') : '<div class="small muted" style="padding:14px">Nothing found.</div>';
    res.classList.add('show');
  };
  q.onkeydown = e => { if (e.key === 'Enter') { const a = res.querySelector('a'); if (a) a.click(); } if (e.key === 'Escape') { q.value = ''; res.classList.remove('show'); } };
}
function kpi(label, value, sub, icon, link) {
  return `<a class="card stat catcard" href="${link}"><div class="row between nowrap"><div class="lbl">${label}</div><span class="sicon">${icon}</span></div><div class="n">${value}</div><div class="small muted">${esc(sub)}</div></a>`;
}

/* ================= SHARED: library side (KB + SOPs) ================= */
function libSide(kind) {
  const isKb = kind === 'kb', list = DB[kind], q = UI.q[kind].toLowerCase(), cat = UI.cat[kind];
  const text = x => isKb ? x.title + ' ' + x.body + ' ' + x.category : x.title + ' ' + x.steps + ' ' + x.notes + ' ' + x.category;
  let vis = list.filter(x => (!q || text(x).toLowerCase().includes(q)) && (cat === 'All' || (cat === 'Pinned' ? x.pinned : x.category === cat)));
  const cats = [...new Set(list.map(x => x.category || 'Other'))].sort();
  const groups = [];
  const pinned = vis.filter(x => x.pinned);
  if (pinned.length && cat !== 'Pinned') groups.push(['Pinned', pinned]);
  cats.forEach(c => { const g = vis.filter(x => x.category === c && (cat === 'Pinned' || !x.pinned)); if (g.length) groups.push([c, g]); });
  if (cat === 'Pinned') groups.splice(0, groups.length, ['Pinned', pinned]);
  const focused = document.activeElement && document.activeElement.id === 'sideQ';
  $('side').innerHTML = `
    <div class="side-head"><div class="eyebrow">${isKb ? 'Quick answers' : 'Step by step'}</div><h2>${isKb ? 'Knowledge Base' : 'SOP Library'}</h2>
      <div class="small muted" style="margin-top:4px">${list.length} ${isKb ? 'articles' : 'SOPs'} · ${cats.length} categories</div></div>
    <div class="side-tools">
      <div class="search">${I.search}<input class="input" id="sideQ" placeholder="Search…" value="${esc(UI.q[kind])}"></div>
      <select class="input" id="sideCat"><option value="All">All categories</option><option value="Pinned" ${cat === 'Pinned' ? 'selected' : ''}>📌 Pinned</option>${cats.map(c => `<option ${cat === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
    </div>
    <div class="side-list">
      <a class="nav ${!UI.id ? 'active' : ''}" href="#/${kind}"><span class="avatar">${I.grid.replace('<svg', '<svg style="width:16px"')}</span><span class="txt"><span class="t">Overview</span><span class="meta">Categories &amp; stats</span></span></a>
      ${groups.map(([g, items]) => `<div class="group">${esc(g)} · ${items.length}</div>` + items.map(x => `
        <a class="nav ${UI.id === x.id ? 'active' : ''}" href="#/${kind}/${encodeURIComponent(x.id)}">
          <span class="dot ${isKb ? 'on' : (x.loom ? 'on' : '')}"></span>
          <span class="txt"><span class="t">${esc(x.title)}</span><span class="meta">${isKb ? esc(x.category) : (stepsOf(x).length ? stepsOf(x).length + ' steps' : 'No steps yet') + (x.loom ? ' · ▶ video' : '') + (repliesFor(x.id).length ? ' · 💬 ' + repliesFor(x.id).length : '')}</span></span>
        </a>`).join('')).join('')}
      ${!groups.length ? '<div class="empty" style="margin:10px">Nothing matches.</div>' : ''}
    </div>
    <div class="side-foot"><button class="btn primary block" onclick="${isKb ? 'openKbModal()' : 'openSopModal()'}">${I.plus} ${isKb ? 'Add article' : 'Add SOP'}</button></div>`;
  const sq = $('sideQ');
  sq.oninput = e => { UI.q[kind] = e.target.value; libSide(kind); };
  if (focused) { sq.focus(); sq.setSelectionRange(sq.value.length, sq.value.length); }
  $('sideCat').onchange = e => { UI.cat[kind] = e.target.value; libSide(kind); };
}
function libHome(kind) {
  const isKb = kind === 'kb', list = DB[kind];
  const cats = [...new Set(list.map(x => x.category || 'Other'))].sort().map(c => [c, list.filter(x => x.category === c).length]);
  const recent = list.slice().sort((a, b) => String(b.updated).localeCompare(String(a.updated))).slice(0, 6);
  $('main').innerHTML = `<div class="inner">
    ${modeBanner()}
    <div class="hero maroon">
      <div class="eyebrow">${esc(cfg.studio)}</div>
      <h1>${isKb ? 'Knowledge <em>Base</em>' : 'SOP <em>Library</em>'}</h1>
      <div class="sub">${isKb ? 'Quick answers, policies, prices and contacts.' : 'How we do things, step by step.'}</div>
      <div class="row" style="margin-top:16px"><button class="btn tan" onclick="${isKb ? 'openKbModal()' : 'openSopModal()'}">${I.plus} ${isKb ? 'Add article' : 'Add SOP'}</button></div>
    </div>
    <div class="card mb">
      <h3>${I.grid} Browse by category</h3>
      <div class="grid g4" style="margin-top:14px;gap:10px">${cats.map(([c, n]) => `<a class="catcard" href="#/${kind}" onclick="UI.cat.${kind}='${jsq(c)}';UI.q.${kind}=''"><span class="pill tan" style="align-self:flex-start">${esc(c)}</span><b>${n}</b><span class="small muted">${isKb ? 'article' : 'SOP'}${n === 1 ? '' : 's'}</span></a>`).join('') || '<div class="empty">Nothing here yet.</div>'}</div>
    </div>
    <div class="card"><h3>${I.list} Recently updated</h3><div style="margin-top:6px">${recent.map(x => `<a class="li" href="#/${kind}/${encodeURIComponent(x.id)}"><span class="dot on"></span><div style="flex:1;min-width:0"><div class="t b">${esc(x.title)}</div><div class="small muted">${esc(x.category)}</div></div>${I.right.replace('<svg', '<svg style="width:16px;color:var(--muted)"')}</a>`).join('') || '<div class="empty">Nothing yet.</div>'}</div></div>
  </div>`;
}

/* ================= KNOWLEDGE BASE ================= */
function renderKbSide() { libSide('kb'); }
function mdLite(s) {
  const lines = String(s || '').split('\n'); let out = '', ul = false;
  const close = () => { if (ul) { out += '</ul>'; ul = false; } };
  lines.forEach(l => {
    const t = l.trim();
    if (/^#{1,3}\s/.test(t)) { close(); out += `<h4>${linkify(t.replace(/^#+\s*/, ''))}</h4>`; }
    else if (/^[-•*]\s/.test(t)) { if (!ul) { out += '<ul>'; ul = true; } out += `<li>${bolden(linkify(t.replace(/^[-•*]\s*/, '')))}</li>`; }
    else if (!t) close();
    else { close(); out += `<p>${bolden(linkify(t))}</p>`; }
  });
  close(); return out;
}
const bolden = h => h.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
function renderKbMain() {
  const a = DB.kb.find(x => x.id === UI.id);
  if (!a) return libHome('kb');
  $('main').innerHTML = `<div class="inner" style="max-width:900px">
    ${backBtn('#/kb', 'Knowledge')}
    <div class="crumb">Knowledge Base ${I.right.replace('<svg', '<svg style="width:12px"')} ${esc(a.category)}</div>
    <div class="titlebar">
      <div style="min-width:0"><h1>${esc(a.title)}</h1>
        <div class="row" style="gap:6px;margin-top:10px"><span class="pill tan">${esc(a.category)}</span>${a.pinned ? '<span class="pill warn">📌 Pinned</span>' : ''}<span class="small muted">Updated ${esc(String(a.updated || '').slice(0, 10))}</span></div></div>
      <div class="row nowrap" style="gap:4px">
        <button class="icon ${a.pinned ? 'on' : ''}" title="${a.pinned ? 'Unpin' : 'Pin'}" onclick="togglePin('kb','${jsq(a.id)}')">${I.pin}</button>
        <button class="icon" title="Copy" onclick="copyText(DB.kb.find(x=>x.id==='${jsq(a.id)}').body,'Article')">${I.copy}</button>
        <button class="btn" onclick="openKbModal('${jsq(a.id)}')">${I.edit} Edit</button>
        <button class="btn danger" onclick="delItem('kb','${jsq(a.id)}')">${I.trash}</button>
      </div>
    </div>
    <div class="card prose">${mdLite(a.body) || '<div class="muted">No content yet.</div>'}
      ${a.link ? `<a class="btn primary" style="margin-top:8px" href="${esc(href(a.link))}" target="_blank" rel="noopener">${I.ext} Open link</a>` : ''}</div>
  </div>`;
}
function openKbModal(id) {
  const a = id ? DB.kb.find(x => x.id === id) : { title: '', category: UI.cat.kb !== 'All' && UI.cat.kb !== 'Pinned' ? UI.cat.kb : '', body: '', link: '', pinned: false };
  const cats = [...new Set([...KB_CATS, ...DB.kb.map(x => x.category)])];
  openModal(`${modalHead(id ? 'Edit article' : 'New article')}
    <input type="hidden" id="mId" value="${esc(id || '')}">
    <div class="field"><label>Title</label><input class="input" id="mTitle" value="${esc(a.title)}" placeholder="e.g. Cancellation policy"></div>
    <div class="f2"><div class="field"><label>Category</label><input class="input" id="mCat" list="mCats" value="${esc(a.category)}" placeholder="Pick or type"><datalist id="mCats">${cats.map(c => `<option value="${esc(c)}">`).join('')}</datalist></div>
      <div class="field"><label>Link (optional)</label><input class="input" id="mLink" value="${esc(a.link)}" placeholder="https://…"></div></div>
    <div class="field"><label>Content</label><textarea class="input" id="mBody" rows="12" placeholder="Write it how you'd explain it.&#10;## Heading&#10;- bullet point&#10;**bold text**">${esc(a.body)}</textarea>
      <div class="small muted" style="margin-top:6px">Use <b>## </b> for a heading, <b>- </b> for bullets and <b>**words**</b> for bold.</div></div>
    <label class="row small" style="margin-top:12px;gap:8px"><input type="checkbox" class="chk" id="mPin" ${a.pinned ? 'checked' : ''}> Pin to the top</label>
    ${modalFoot('saveKb()')}`);
}
async function saveKb() {
  const title = $('mTitle').value.trim(); if (!title) return toast('Add a title');
  const id = $('mId').value || uid();
  const row = { id, title, category: $('mCat').value.trim() || 'Other', link: $('mLink').value.trim(), body: $('mBody').value, pinned: $('mPin').checked };
  closeModal();
  const saving = Store.upsert('kb', row);   // shows on screen straight away
  go('#/kb/' + encodeURIComponent(id));
  await saving; toast('Article saved');
}

/* ================= SOPs ================= */
function renderSopSide() { libSide('sops'); }
function stepsOf(s) {
  const txt = String(s.steps || '').trim(); if (!txt) return [];
  return txt.split(/\n+/).map(l => l.trim().replace(/^(\d{1,2}[.)]|[-•●*])\s*/, '')).filter(Boolean);
}
const repliesFor = sopId => DB.replies.filter(r => r.sopId === sopId);
const fieldsIn = text => [...new Set((String(text).match(/\{([^{}|]{1,40})\}/g) || []).map(m => m.slice(1, -1).trim()))];
function autoVal(k) {
  if (/^date$/i.test(k)) return longDate(today());
  if (/^your name$/i.test(k)) return cfg.me || '';
  if (/^studio$/i.test(k)) return cfg.studio || '';
  return '';
}
const valFor = k => (UI.fill[k] || '').trim() || autoVal(k);
const fillText = t => String(t).replace(/\{([^{}|]{1,40})\}/g, (m, k) => valFor(k.trim()) || m);
const markText = t => esc(fillText(t)).replace(/\{([^{}|]{1,40})\}/g, '<mark>{$1}</mark>');

function renderSopMain() {
  const s = DB.sops.find(x => x.id === UI.id);
  if (!s) return libHome('sops');
  const steps = stepsOf(s), ticks = UI.ticks[s.id] || {};
  const doneN = steps.filter((_, i) => ticks[i]).length;
  const reps = repliesFor(s.id);
  const fields = fieldsIn(reps.map(r => r.body).join(' ')).filter(f => !autoVal(f));
  $('main').innerHTML = `<div class="inner">
    ${backBtn('#/sops', 'SOPs')}
    <div class="crumb">SOP Library ${I.right.replace('<svg', '<svg style="width:12px"')} ${esc(s.category)}</div>
    <div class="titlebar">
      <div style="min-width:0"><h1>${esc(s.title)}</h1>
        <div class="row" style="gap:6px;margin-top:10px"><span class="pill tan">${esc(s.category)}</span><span class="pill">${steps.length} steps</span>${s.loom ? '<span class="pill ok">▶ Walkthrough</span>' : ''}${s.pinned ? '<span class="pill warn">📌 Pinned</span>' : ''}</div></div>
      <div class="row nowrap" style="gap:4px">
        <button class="icon ${s.pinned ? 'on' : ''}" title="${s.pinned ? 'Unpin' : 'Pin'}" onclick="togglePin('sops','${jsq(s.id)}')">${I.pin}</button>
        <button class="icon" title="Copy SOP" onclick="copySop('${jsq(s.id)}')">${I.copy}</button>
        <button class="btn" onclick="openSopModal('${jsq(s.id)}')">${I.edit} Edit</button>
        <button class="btn danger" onclick="delItem('sops','${jsq(s.id)}')">${I.trash}</button>
      </div>
    </div>
    <div class="grid g-main">
      <div class="card">
        <div class="row between"><h3>${I.list} Step by step</h3>${steps.length ? `<span class="small muted">${doneN}/${steps.length} ticked ${doneN ? `· <a href="#" onclick="UI.ticks['${jsq(s.id)}']={};renderSopMain();return false">reset</a>` : ''}</span>` : ''}</div>
        ${steps.length ? `<div class="bar"><i style="width:${Math.round(doneN / steps.length * 100)}%"></i></div>` : ''}
        <div style="margin-top:4px">${steps.length ? steps.map((x, i) => `<div class="step ${ticks[i] ? 'done' : ''}" onclick="tickStep('${jsq(s.id)}',${i})"><span class="k">${ticks[i] ? '✓' : i + 1}</span><div class="body">${bolden(linkify(x))}</div></div>`).join('')
          : `<div class="empty">No steps yet.<br><button class="btn soft" style="margin-top:10px" onclick="openSopModal('${jsq(s.id)}')">${I.plus} Add steps</button></div>`}</div>
        ${steps.length ? '<div class="small muted" style="margin-top:8px">Tap a step to tick it off while you work. Ticks reset when you reload.</div>' : ''}
      </div>
      <div class="grid" style="align-content:start">
        <div class="card"><h3>${I.play} Walkthrough</h3>
          ${s.loom ? `<a class="btn primary block" style="margin-top:12px" href="${esc(href(s.loom))}" target="_blank" rel="noopener">${I.play} Watch walkthrough</a>` : '<div class="small muted" style="margin-top:8px">No video yet. Paste a Loom or Drive link.</div>'}
          <input class="input" style="margin-top:10px;font-size:12.5px" placeholder="Paste a Loom / Drive link…" value="${esc(s.loom)}" onchange="saveSopField('${jsq(s.id)}','loom',this.value.trim(),true)">
        </div>
        <div class="card"><div class="row between"><h3>${I.note} Notes</h3><span class="saved" id="notesSaved">Saved ✓</span></div>
          <textarea class="input note-bg" id="sopNotes" rows="7" style="margin-top:10px" placeholder="Tips, links, who to ask… saves automatically.">${esc(s.notes || '')}</textarea></div>
      </div>
    </div>
    <div class="card mt">
      <div class="row between"><div><h3>${I.chat} Saved replies</h3><div class="small muted" style="margin-top:2px">Copy-ready messages for this task. Put details in curly brackets, like {First name}.</div></div>
        <button class="btn primary" onclick="openReplyModal('${jsq(s.id)}')">${I.plus} New reply</button></div>
      ${fields.length ? `<div class="fillbar">${fields.map(f => `<label>${esc(f)}<input class="input" data-f="${esc(f)}" value="${esc(UI.fill[f] || '')}" placeholder="${esc(f)}"></label>`).join('')}<button class="btn soft" onclick="UI.fill={};renderSopMain()">Clear</button></div>` : ''}
      <div id="replyList">${reps.map(replyCard).join('') || '<div class="empty" style="margin-top:14px">No saved replies yet. Add the messages you send for this task so they\'re one click away.</div>'}</div>
    </div>
  </div>`;
  const nb = $('sopNotes'); let tm;
  nb.oninput = () => { clearTimeout(tm); tm = setTimeout(() => saveSopField(s.id, 'notes', nb.value), 900); };
  nb.onblur = () => { clearTimeout(tm); if (nb.value !== (s.notes || '')) saveSopField(s.id, 'notes', nb.value); };
  document.querySelectorAll('.fillbar input').forEach(inp => inp.oninput = () => {
    UI.fill[inp.dataset.f] = inp.value;
    document.querySelectorAll('#replyList .reply .body').forEach((b, i) => { if (reps[i]) b.innerHTML = markText(reps[i].body); });
  });
}
function replyCard(r) {
  return `<div class="reply"><div class="row between nowrap" style="gap:8px">
      <div style="min-width:0"><div class="chan">${esc(r.channel)}</div><b style="font-size:15px">${esc(r.title)}</b></div>
      <div class="row nowrap" style="gap:4px">
        <button class="icon" title="Edit" onclick="openReplyModal('${jsq(r.sopId)}','${jsq(r.id)}')">${I.edit}</button>
        <button class="icon" title="Delete" onclick="delReply('${jsq(r.id)}')">${I.trash}</button>
        <button class="btn primary" onclick="copyReply('${jsq(r.id)}',this)">${I.copy} Copy</button></div></div>
    <div class="body">${markText(r.body)}</div></div>`;
}
function copyReply(id, btn) {
  const r = DB.replies.find(x => x.id === id); const text = fillText(r.body);
  copyText(text, 'Reply', btn);
  const left = fieldsIn(text); if (left.length) setTimeout(() => toast('Still to fill in: ' + left.join(', ')), 900);
}
function tickStep(id, i) { UI.ticks[id] = UI.ticks[id] || {}; UI.ticks[id][i] = !UI.ticks[id][i]; renderSopMain(); }
function copySop(id) {
  const s = DB.sops.find(x => x.id === id);
  copyText(s.title + '\n\n' + stepsOf(s).map((x, i) => (i + 1) + '. ' + x).join('\n') + (s.loom ? '\n\nWalkthrough: ' + s.loom : ''), 'SOP');
}
async function saveSopField(id, field, value, rerender) {
  const s = DB.sops.find(x => x.id === id); if (!s) return;
  await Store.upsert('sops', Object.assign({}, s, { [field]: value }));
  if (field === 'notes') { const el = $('notesSaved'); if (el) { el.classList.add('show'); setTimeout(() => el.classList.remove('show'), 1500); } }
  else toast('Saved');
  if (rerender) render();
}
function openSopModal(id) {
  const s = id ? DB.sops.find(x => x.id === id) : { title: '', category: UI.cat.sops !== 'All' && UI.cat.sops !== 'Pinned' ? UI.cat.sops : '', steps: '', loom: '', notes: '', pinned: false };
  const cats = [...new Set([...SOP_CATS, ...DB.sops.map(x => x.category)])];
  openModal(`${modalHead(id ? 'Edit SOP' : 'New SOP')}
    <input type="hidden" id="mId" value="${esc(id || '')}">
    <div class="field"><label>SOP title</label><input class="input" id="mTitle" value="${esc(s.title)}" placeholder="e.g. Opening the studio"></div>
    <div class="f2"><div class="field"><label>Category</label><input class="input" id="mCat" list="mCats" value="${esc(s.category)}" placeholder="Pick or type"><datalist id="mCats">${cats.map(c => `<option value="${esc(c)}">`).join('')}</datalist></div>
      <div class="field"><label>Loom / walkthrough link</label><input class="input" id="mLoom" value="${esc(s.loom)}" placeholder="https://www.loom.com/…"></div></div>
    <div class="field"><label>Steps <span style="font-weight:500">(one step per line)</span></label><textarea class="input" id="mSteps" rows="9" placeholder="Open Mindbody&#10;Go to …">${esc(stepsOf(s).join('\n'))}</textarea></div>
    <div class="field"><label>Notes</label><textarea class="input" id="mNotes" rows="3">${esc(s.notes)}</textarea></div>
    <label class="row small" style="margin-top:12px;gap:8px"><input type="checkbox" class="chk" id="mPin" ${s.pinned ? 'checked' : ''}> Pin to the top</label>
    ${modalFoot('saveSop()')}`);
}
async function saveSop() {
  const title = $('mTitle').value.trim(); if (!title) return toast('Add a title');
  const id = $('mId').value || uid();
  const steps = $('mSteps').value.split('\n').map(x => x.trim()).filter(Boolean).join('\n');
  const row = { id, title, category: $('mCat').value.trim() || 'Admin', loom: $('mLoom').value.trim(), steps, notes: $('mNotes').value, pinned: $('mPin').checked };
  closeModal();
  const saving = Store.upsert('sops', row);   // shows on screen straight away
  go('#/sops/' + encodeURIComponent(id));
  await saving; toast('SOP saved');
}
function openReplyModal(sopId, id) {
  const r = id ? DB.replies.find(x => x.id === id) : { title: '', channel: 'SMS', body: '' };
  openModal(`${modalHead(id ? 'Edit reply' : 'New saved reply')}
    <input type="hidden" id="mId" value="${esc(id || '')}"><input type="hidden" id="mSop" value="${esc(sopId)}">
    <div class="f2"><div class="field"><label>Name</label><input class="input" id="mTitle" value="${esc(r.title)}" placeholder="e.g. Trial follow-up"></div>
      <div class="field"><label>Channel</label><select class="input" id="mChan">${[...new Set([...CHANNELS, r.channel])].map(c => `<option ${c === r.channel ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></div></div>
    <div class="field"><label>Message</label><textarea class="input" id="mBody" rows="9" placeholder="Hi {First name}, …">${esc(r.body)}</textarea>
      <div class="small muted" style="margin-top:6px">Put details in curly brackets, like <b>{First name}</b>. <b>{Date}</b>, <b>{Your name}</b> and <b>{Studio}</b> fill in automatically.</div></div>
    ${modalFoot('saveReply()')}`);
}
async function saveReply() {
  const body = $('mBody').value.trim(); if (!body) return toast('Write the message first');
  const row = { id: $('mId').value || uid(), sopId: $('mSop').value, title: $('mTitle').value.trim() || 'Reply', channel: $('mChan').value, body };
  closeModal(); await Store.upsert('replies', row); toast('Reply saved'); render();
}
async function delReply(id) {
  const r = DB.replies.find(x => x.id === id);
  if (!await confirmBox('Delete this reply?', r.title)) return;
  await Store.remove('replies', id); toast('Deleted'); render();
}
async function togglePin(t, id) {
  const x = DB[t].find(y => y.id === id);
  await Store.upsert(t, Object.assign({}, x, { pinned: !x.pinned })); toast(!x.pinned ? 'Pinned' : 'Unpinned'); render();
}
async function delItem(t, id) {
  const x = DB[t].find(y => y.id === id);
  if (!await confirmBox('Delete "' + x.title + '"?', t === 'sops' ? 'Its saved replies will be deleted too.' : 'This cannot be undone.')) return;
  await Store.remove(t, id);
  if (t === 'sops') for (const r of repliesFor(id)) await Store.remove('replies', r.id);
  toast('Deleted'); go('#/' + t);
}

/* ================= ACCOUNTS ================= */
function visibleAccs() {
  const q = UI.q.accounts.toLowerCase();
  return DB.accounts.filter(a => !q || (a.platform + ' ' + a.username + ' ' + a.notes + ' ' + a.url).toLowerCase().includes(q)).sort((a, b) => String(a.platform).localeCompare(String(b.platform)));
}
function renderAccSide() {
  const list = visibleAccs(), focused = document.activeElement && document.activeElement.id === 'sideQ';
  $('side').innerHTML = `
    <div class="side-head"><div class="eyebrow">Restricted · staff only</div><h2>Accounts</h2>
      <div class="small muted" style="margin-top:4px">${DB.accounts.length} account${DB.accounts.length === 1 ? '' : 's'} · ${DB.accounts.filter(a => a.verified).length} verified</div></div>
    <div class="side-tools"><div class="search">${I.search}<input class="input" id="sideQ" placeholder="Search platform or email…" value="${esc(UI.q.accounts)}"></div></div>
    <div class="side-list">
      <a class="nav ${!UI.id ? 'active' : ''}" href="#/accounts"><span class="avatar">${I.grid.replace('<svg', '<svg style="width:16px"')}</span><span class="txt"><span class="t">All accounts</span><span class="meta">Overview &amp; quick copy</span></span></a>
      ${list.length ? `<div class="group">Accounts · ${list.length}</div>` : ''}
      ${list.map(a => `
        <a class="nav ${UI.id === a.id ? 'active' : ''}" href="#/accounts/${encodeURIComponent(a.id)}">
          <span class="avatar">${esc(initials(a.platform))}</span>
          <span class="txt"><span class="t" style="-webkit-line-clamp:1">${esc(a.platform)} ${a.verified ? '<span style="color:var(--ok)">✓</span>' : ''}</span><span class="meta">${esc(a.username || 'No email saved')}</span></span>
          <span class="qcopy">
            ${a.username ? `<button class="icon" title="Copy email" onclick="event.preventDefault();event.stopPropagation();copyText(accById('${jsq(a.id)}').username,'Email')">${I.mail}</button>` : ''}
            ${a.hasPassword ? `<button class="icon" title="Copy password" onclick="event.preventDefault();event.stopPropagation();quickPw('${jsq(a.id)}')">${I.key}</button>` : ''}
          </span></a>`).join('')}
      ${!DB.accounts.length ? '<div class="empty" style="margin:14px 8px">No accounts yet.</div>' : ''}
    </div>
    <div class="side-foot"><button class="btn primary block" onclick="openAccModal()">${I.plus} Add account</button></div>`;
  const sq = $('sideQ');
  sq.oninput = e => { UI.q.accounts = e.target.value; renderAccSide(); };
  if (focused) { sq.focus(); sq.setSelectionRange(sq.value.length, sq.value.length); }
}
const accById = id => DB.accounts.find(a => a.id === id);
async function quickPw(id) {
  try { const pw = await Store.secret(id); copyText(pw, 'Password'); } catch (e) { toast(e.message); }
}
const twoFA = a => /2fa|passkey|authenticat|code|otp/i.test(a.notes || '');
function renderAccMain() {
  const a = accById(UI.id);
  if (!a) return renderAccHome();
  const pw = UI.secrets[a.id];
  $('main').innerHTML = `<div class="inner" style="max-width:880px">
    ${backBtn('#/accounts', 'Accounts')}
    <div class="titlebar">
      <div class="row nowrap" style="gap:14px;min-width:0">
        <span class="avatar" style="width:58px;height:58px;font-size:20px;border-radius:16px;background:var(--maroon);color:var(--cream);border:0">${esc(initials(a.platform))}</span>
        <div style="min-width:0"><h1>${esc(a.platform)}</h1>
          <div class="row" style="gap:6px;margin-top:6px"><span class="pill ${/active/i.test(a.status) ? 'ok' : 'warn'}">${esc(a.status || 'Active')}</span>${a.verified ? '<span class="pill ok">✓ Verified</span>' : '<span class="pill">Not verified</span>'}${twoFA(a) ? '<span class="pill warn">2FA / code needed</span>' : ''}</div></div>
      </div>
      <div class="row nowrap" style="gap:6px"><button class="btn" onclick="openAccModal('${jsq(a.id)}')">${I.edit} Edit</button><button class="btn danger" onclick="delAcc('${jsq(a.id)}')">${I.trash}</button></div>
    </div>
    <div class="card">
      <h3>${I.shield} Login details</h3>
      <div class="lbl" style="margin:14px 0 6px">Email / username</div>
      <div class="cred"><div class="v">${a.username ? esc(a.username) : '<span class="muted">Not saved</span>'}</div>${a.username ? `<button class="btn primary" onclick="copyText(accById('${jsq(a.id)}').username,'Email',this)">${I.copy} Copy</button>` : ''}</div>
      <div class="lbl" style="margin:14px 0 6px">Password</div>
      <div class="cred"><div class="v">${!a.hasPassword ? '<span class="muted">Not saved</span>' : (UI.showPw && pw !== undefined ? esc(pw) : '••••••••••')}</div>
        ${a.hasPassword ? `<button class="icon" title="${UI.showPw ? 'Hide' : 'Show'}" onclick="togglePw()">${UI.showPw ? I.eyeOff : I.eye}</button><button class="btn primary" onclick="copyPw(this)">${I.copy} Copy</button>` : ''}</div>
      ${a.url ? `<div class="helper"><div style="flex:1;min-width:200px"><b>Quick login</b><div class="small muted">${UI.loginStage === 1 ? 'Email copied and site opened. Paste it, then copy the password.' : 'Copies the email and opens the site. Then one more tap copies the password.'}</div></div>
        <button class="btn primary" onclick="quickLogin()">${I.login} ${UI.loginStage === 1 ? 'Copy password' : 'Start login'}</button></div>` : ''}
      <div class="row between" style="margin-top:14px;padding-top:14px;border-top:1px solid var(--line)">
        <label class="row" style="gap:8px;cursor:pointer;font-weight:600"><input type="checkbox" class="chk" ${a.verified ? 'checked' : ''} onchange="setAccField('${jsq(a.id)}','verified',this.checked)"> Login checked and working</label>
        ${a.url ? `<a class="btn soft" href="${esc(href(a.url))}" target="_blank" rel="noopener">${I.ext} Open ${esc(a.url.replace(/^https?:\/\//, '').replace(/\/$/, ''))}</a>` : ''}
      </div>
    </div>
    <div class="card mt"><div class="row between"><h3>${I.note} Notes / access level</h3><span class="saved" id="accSaved">Saved ✓</span></div>
      <textarea class="input note-bg" id="accNotes" rows="4" style="margin-top:10px" placeholder="Access level, 2FA steps, who holds the authenticator…">${esc(a.notes || '')}</textarea></div>
  </div>`;
  const nb = $('accNotes'); let tm;
  const saveN = async () => { await setAccField(a.id, 'notes', nb.value, true); const el = $('accSaved'); if (el) { el.classList.add('show'); setTimeout(() => el.classList.remove('show'), 1500); } };
  nb.oninput = () => { clearTimeout(tm); tm = setTimeout(saveN, 900); };
  nb.onblur = () => { clearTimeout(tm); if (nb.value !== (a.notes || '')) saveN(); };
  if (a.hasPassword && pw === undefined) Store.secret(a.id).catch(() => {});
}
async function setAccField(id, field, value, quiet) {
  const a = accById(id);
  await Store.upsert('accounts', Object.assign({}, a, { [field]: value, password: '__KEEP__' }));
  if (!quiet) { toast('Saved'); render(); }
}
async function togglePw() {
  UI.showPw = !UI.showPw;
  if (UI.showPw) { try { await Store.secret(UI.id); } catch (e) { toast(e.message); UI.showPw = false; } }
  renderAccMain();
  clearTimeout(UI._pwT);
  if (UI.showPw) UI._pwT = setTimeout(() => { UI.showPw = false; if (UI.route === 'accounts') renderAccMain(); }, 20000);
}
async function copyPw(btn) { try { copyText(await Store.secret(UI.id), 'Password', btn); } catch (e) { toast(e.message); } }
function quickLogin() {
  const a = accById(UI.id);
  if (UI.loginStage === 0) {
    if (a.username) copyText(a.username, 'Email');
    if (a.url) window.open(href(a.url), '_blank', 'noopener');
    UI.loginStage = 1; renderAccMain();
  } else { quickPw(a.id); UI.loginStage = 0; renderAccMain(); }
}
function renderAccHome() {
  const list = visibleAccs(), ver = DB.accounts.filter(a => a.verified).length;
  const attn = DB.accounts.filter(a => !/active/i.test(a.status || 'Active') || !a.hasPassword).length;
  $('main').innerHTML = `<div class="inner">
    ${isSheet() ? '' : `<div class="banner">${I.shield.replace('<svg', '<svg style="width:18px;flex:none;color:var(--tanDk)"')}<div style="flex:1"><b>Passwords are only saved in this browser.</b> Anyone using this computer and browser could see them. Connect your Google Sheet in Settings, or use a password manager for the most sensitive logins.</div></div>`}
    <div class="hero">
      <div class="eyebrow">${I.shield.replace('<svg', '<svg style="width:12px;vertical-align:-1px"')} Restricted · staff only</div>
      <h1>Account &amp; <em>Access</em></h1>
      <div class="sub">Add each login once. Passwords only load when you copy or reveal them.</div>
      <div class="stats"><div><b>${DB.accounts.length}</b><span>Accounts</span></div><div><b>${ver}</b><span>Verified</span></div><div><b>${DB.accounts.filter(twoFA).length}</b><span>Need 2FA</span></div><div><b>${attn}</b><span>Need attention</span></div></div>
      <div class="row" style="margin-top:16px"><button class="btn tan" onclick="openAccModal()">${I.plus} Add account</button></div>
    </div>
    ${!DB.accounts.length ? `<div class="card" style="text-align:center;padding:40px 20px"><h2 style="font-style:italic">No accounts yet</h2><div class="muted" style="margin-top:6px">Add the studio logins one at a time: Mindbody, email, socials, website…</div><button class="btn primary" style="margin-top:16px" onclick="openAccModal()">${I.plus} Add the first account</button></div>` : `
    <div class="card tablewrap"><h3 style="margin-bottom:8px">${I.key} Quick copy</h3>
      <table><tr><th>Platform</th><th>Email / username</th><th>Status</th><th></th></tr>
      ${list.map(a => `<tr class="click" onclick="go('#/accounts/${jsq(encodeURIComponent(a.id))}')">
        <td><div class="row nowrap" style="gap:10px"><span class="avatar" style="width:30px;height:30px;font-size:11px">${esc(initials(a.platform))}</span><b style="font-weight:600">${esc(a.platform)}</b></div></td>
        <td style="font-family:ui-monospace,Menlo,monospace;font-size:12.5px;word-break:break-all">${esc(a.username) || '<span class="muted">–</span>'}</td>
        <td><span class="pill ${/active/i.test(a.status || 'Active') ? 'ok' : 'warn'}">${esc(a.status || 'Active')}</span></td>
        <td style="white-space:nowrap;text-align:right">
          ${a.username ? `<button class="icon" title="Copy email" onclick="event.stopPropagation();copyText(accById('${jsq(a.id)}').username,'Email')">${I.mail}</button>` : ''}
          ${a.hasPassword ? `<button class="icon" title="Copy password" onclick="event.stopPropagation();quickPw('${jsq(a.id)}')">${I.key}</button>` : ''}</td></tr>`).join('')}
      </table></div>`}
  </div>`;
}
function openAccModal(id) {
  const a = id ? accById(id) : { platform: '', url: '', username: '', status: 'Active', notes: '', hasPassword: false };
  openModal(`${modalHead(id ? 'Edit ' + a.platform : 'Add account')}
    <input type="hidden" id="mId" value="${esc(id || '')}">
    <div class="f2">
      <div class="field"><label>Platform</label><input class="input" id="mPlat" value="${esc(a.platform)}" placeholder="e.g. Mindbody"></div>
      <div class="field"><label>Website</label><input class="input" id="mUrl" value="${esc(a.url)}" placeholder="mindbodyonline.com"></div>
      <div class="field"><label>Email / username</label><input class="input" id="mUser" value="${esc(a.username)}" autocomplete="off"></div>
      <div class="field"><label>Password</label><input class="input" id="mPw" type="password" autocomplete="new-password" placeholder="${id && a.hasPassword ? 'Leave blank to keep the current one' : 'Password'}"></div>
    </div>
    <div class="field"><label>Status</label><select class="input" id="mStatus">${['Active', 'To confirm', 'Needs reset', 'Inactive'].map(s => `<option ${s === a.status ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
    <div class="field"><label>Notes / access level</label><textarea class="input" id="mNotes" rows="3" placeholder="2FA, passkey, who holds the authenticator…">${esc(a.notes)}</textarea></div>
    ${modalFoot('saveAcc()', 'Save account')}`);
}
async function saveAcc() {
  const platform = $('mPlat').value.trim(); if (!platform) return toast('Add a platform name');
  const id = $('mId').value, pw = $('mPw').value, nid = id || uid();
  const prev = id ? accById(id) : {};
  // read every field before the form closes (closing it removes the inputs)
  const row = { id: nid, platform, url: $('mUrl').value.trim(), username: $('mUser').value.trim(),
    password: id && !pw ? '__KEEP__' : pw, status: $('mStatus').value, notes: $('mNotes').value.trim(), verified: !!prev.verified };
  closeModal();
  const saving = Store.upsert('accounts', row);   // shows on screen straight away
  go('#/accounts/' + encodeURIComponent(nid));
  await saving; toast('Account saved');
}
async function delAcc(id) {
  const a = accById(id);
  if (!await confirmBox('Delete ' + a.platform + '?', 'This permanently removes the login, password and notes.')) return;
  await Store.remove('accounts', id); toast('Account deleted'); go('#/accounts');
}

/* ================= TASKS + SOD / EOD ================= */
const PRI = { High: 1, Medium: 2, Low: 3 };
const sortTasks = (a, b) => ((a.status === 'Completed') - (b.status === 'Completed')) || ((PRI[a.priority] || 4) - (PRI[b.priority] || 4)) || String(a.dueDate || '').localeCompare(String(b.dueDate || ''));
const openTasks = () => DB.tasks.filter(t => t.status !== 'Completed');
const isOverdue = t => t.status !== 'Completed' && t.dueDate && t.dueDate < today();
function statusOf(t) { return t.status === 'Completed' ? 'Completed' : isOverdue(t) ? 'Overdue' : 'Pending'; }
function weekRange(s) { const d = parseYmd(s), day = d.getDay(); const mon = new Date(d); mon.setDate(d.getDate() + (day === 0 ? -6 : 1 - day)); const sun = new Date(mon); sun.setDate(mon.getDate() + 6); return [ymd(mon), ymd(sun)]; }

function taskRow(t, compact) {
  const st = statusOf(t), id = jsq(t.id);
  return `<div class="task ${st === 'Completed' ? 'done' : ''}">
    <input type="checkbox" class="chk" style="margin-top:2px" ${st === 'Completed' ? 'checked' : ''} onchange="toggleTask('${id}',this.checked)">
    <div class="grow">
      <div class="tt">${esc(t.task)}</div>
      <div class="meta"><span class="pill pri-${esc(t.priority)}">${esc(t.priority)}</span><span class="pill">${esc(t.category)}</span>
        ${st === 'Overdue' ? `<span class="pill bad">Overdue · due ${shortDate(t.dueDate)}</span>` : t.dueDate && t.dueDate !== t.date ? `<span class="pill">Due ${shortDate(t.dueDate)}</span>` : ''}
        ${UI.taskView !== 'day' || compact ? `<span class="small muted">${shortDate(t.date)}</span>` : ''}
        ${st === 'Completed' && t.completedAt ? `<span class="small muted">Done ${esc(timeOf(t.completedAt))}</span>` : ''}</div>
      ${compact ? (t.notes ? `<div class="small muted" style="margin-top:4px">📝 ${esc(t.notes)}</div>` : '') : `<textarea class="input note-bg" rows="${Math.min(8, String(t.notes || '').split('\n').length)}" placeholder="Notes / updates…" onchange="setTaskField('${id}','notes',this.value)">${esc(t.notes || '')}</textarea>`}
    </div>
    ${compact ? '' : `<div class="row nowrap" style="gap:2px">
      ${st !== 'Completed' && t.date !== UI.day ? `<button class="icon" title="Move to ${shortDate(UI.day)}" onclick="moveTask('${id}')">${I.move}</button>` : ''}
      <button class="icon" title="Edit" onclick="openTaskModal('${id}')">${I.edit}</button>
      <button class="icon" title="Delete" onclick="delTask('${id}')">${I.trash}</button></div>`}
  </div>`;
}
function tasksForView() {
  const d = UI.day, t = today();
  let list;
  switch (UI.taskView) {
    case 'week': { const [a, b] = weekRange(d); list = DB.tasks.filter(x => x.date >= a && x.date <= b); break; }
    case 'overdue': list = DB.tasks.filter(isOverdue); break;
    case 'open': list = openTasks(); break;
    case 'done': list = DB.tasks.filter(x => x.status === 'Completed').sort((a, b) => String(b.completedAt).localeCompare(String(a.completedAt))).slice(0, 100); return list;
    default: list = DB.tasks.filter(x => x.date === d);
  }
  return list.sort(sortTasks);
}
function renderTasks() {
  if (!UI.day) UI.day = today();
  const d = UI.day, t = today();
  const dayTasks = DB.tasks.filter(x => x.date === d), done = dayTasks.filter(x => x.status === 'Completed');
  const overdue = DB.tasks.filter(isOverdue);
  const carry = DB.tasks.filter(x => x.date < d && x.status !== 'Completed');
  const sod = DB.logs.filter(l => l.date === d && l.type === 'SOD').pop(), eod = DB.logs.filter(l => l.date === d && l.type === 'EOD').pop();
  const rate = dayTasks.length ? Math.round(done.length / dayTasks.length * 100) : 0;
  const list = tasksForView();
  $('main').innerHTML = `<div class="inner" style="max-width:1240px">
    ${modeBanner()}
    <div class="hero">
      <div class="row between" style="align-items:flex-start">
        <div><div class="eyebrow">${esc(cfg.studio)} · ${d === t ? 'Today' : esc(longDate(d))}</div>
          <h1>Start &amp; <em>End</em> of Day</h1>
          <div class="sub">${esc(longDate(d))}</div></div>
        <div class="datebar">
          <button class="btn sm" onclick="shiftDay(-1)" title="Previous day">${I.left}</button>
          <input type="date" class="input" id="dayPick" value="${d}" onchange="UI.day=this.value||today();renderTasks()" style="background:rgba(255,255,255,.1);color:var(--cream);border-color:rgba(255,255,255,.25);color-scheme:dark">
          <button class="btn sm" onclick="UI.day=today();renderTasks()">Today</button>
          <button class="btn sm" onclick="shiftDay(1)" title="Next day">${I.right}</button>
        </div>
      </div>
      <div class="stats">
        <div><b>${done.length}/${dayTasks.length}</b><span>Done</span></div>
        <div><b>${rate}%</b><span>Complete</span></div>
        <div><b>${overdue.length}</b><span>Overdue</span></div>
        <div><b>${sod ? esc(timeOf(sod.savedAt)) : '–'}</b><span>SOD sent</span></div>
        <div><b>${eod ? esc(timeOf(eod.savedAt)) : '–'}</b><span>EOD sent</span></div>
      </div>
    </div>

    <div class="grid g-main">
      <div class="grid" style="align-content:start">
        <div class="card">
          <div class="row between"><h3>${I.plus} Quick add</h3><span class="small muted">Adds to ${esc(shortDate(d))}</span></div>
          <div class="entry">
            <div><label class="fl">Task</label><input class="input" id="qTask" placeholder="What needs doing?"></div>
            <div><label class="fl">Category</label><select class="input" id="qCat">${TASK_CATS.map(c => `<option>${c}</option>`).join('')}</select></div>
            <div><label class="fl">Priority</label><select class="input" id="qPri"><option>Medium</option><option>High</option><option>Low</option></select></div>
          </div>
          <div class="row between" style="margin-top:12px">
            <button class="btn soft sm" onclick="openTaskModal()">More options (due date, repeat Mon–Fri)…</button>
            <button class="btn primary" onclick="quickAdd()">${I.plus} Add task</button>
          </div>
        </div>

        <div class="card">
          <div class="row between"><h3>${I.tasks} Tasks</h3>
            ${carry.length ? `<button class="btn sm tan" onclick="carryOver()" title="Move unfinished tasks from earlier days onto ${esc(shortDate(d))}">${I.move} Bring ${carry.length} unfinished to ${d === t ? 'today' : shortDate(d)}</button>` : ''}</div>
          <div class="chips" style="margin:12px 0 4px">
            ${[['day', 'This day'], ['week', 'This week'], ['open', 'All open'], ['overdue', 'Overdue'], ['done', 'Completed']].map(([k, l]) => `<button class="chip ${UI.taskView === k ? 'active' : ''}" onclick="UI.taskView='${k}';renderTasks()">${l}</button>`).join('')}
          </div>
          <div>${list.length ? list.map(x => taskRow(x)).join('') : `<div class="empty" style="margin-top:10px">${UI.taskView === 'day' ? 'No tasks on this day yet. Add your focus list above.' : 'Nothing here.'}</div>`}</div>
        </div>
      </div>

      <div class="grid" style="align-content:start">
        <div class="card">
          <h3>${I.send} Message to ${esc(cfg.manager || 'your manager')}</h3>
          <div class="row" style="margin-top:12px;gap:8px">
            <button class="btn ${UI.msgType === 'SOD' ? 'primary' : ''}" onclick="genMsg('SOD')">${I.sun} Generate SOD</button>
            <button class="btn ${UI.msgType === 'EOD' ? 'primary' : ''}" onclick="genMsg('EOD')">${I.moon} Generate EOD</button>
          </div>
          <textarea class="input msgbox" id="msgBox" style="margin-top:12px" placeholder="Tap Generate SOD at the start of your shift (2 PM Melbourne), or Generate EOD before you finish (6 PM). You can edit the message before sending.">${esc(UI.msg)}</textarea>
          <div class="grid g2" style="margin-top:10px;gap:8px">
            <button class="btn primary" onclick="sendMsg('copy',this)">${I.copy} Copy</button>
            <button class="btn" onclick="sendMsg('whatsapp')">${I.wa} WhatsApp</button>
            <button class="btn" onclick="sendMsg('email')">${I.mail} Email</button>
            <button class="btn tan" onclick="sendMsg('log')">${I.check} Mark as sent</button>
          </div>
          <div class="small muted" style="margin-top:10px">Copy, WhatsApp and Email also save the message to the Tracker for ${esc(shortDate(d))}.</div>
        </div>
        ${sod || eod ? `<div class="card"><h3>${I.cal} Sent on this day</h3>
          ${sod ? `<details class="raw"><summary>SOD · ${esc(timeOf(sod.savedAt))}</summary><pre>${esc(sod.message)}</pre></details>` : ''}
          ${eod ? `<details class="raw"><summary>EOD · ${esc(timeOf(eod.savedAt))}</summary><pre>${esc(eod.message)}</pre></details>` : ''}</div>` : ''}
      </div>
    </div>
  </div>`;
  $('qTask').addEventListener('keydown', e => { if (e.key === 'Enter') quickAdd(); });
  $('msgBox').addEventListener('input', e => { UI.msg = e.target.value; });
}
function shiftDay(n) { UI.day = addDays(UI.day || today(), n); UI.msg = ''; UI.msgType = ''; renderTasks(); }
function newTask(o) {
  const now = new Date().toISOString();
  return Object.assign({ id: uid(), date: UI.day || today(), task: '', category: 'Other', priority: 'Medium', dueDate: '', status: 'Pending', notes: '', completedAt: '', createdAt: now }, o);
}
async function quickAdd() {
  const task = $('qTask').value.trim(); if (!task) { toast('Type a task first'); $('qTask').focus(); return; }
  const d = UI.day || today();
  await Store.upsert('tasks', newTask({ task, category: $('qCat').value, priority: $('qPri').value, date: d, dueDate: d }));
  toast('Task added'); renderTasks(); setTimeout(() => $('qTask') && $('qTask').focus(), 30);
}
async function toggleTask(id, on) {
  const t = DB.tasks.find(x => x.id === id);
  await Store.upsert('tasks', Object.assign({}, t, { status: on ? 'Completed' : 'Pending', completedAt: on ? new Date().toISOString() : '' }));
  render();
}
async function setTaskField(id, f, v) { const t = DB.tasks.find(x => x.id === id); await Store.upsert('tasks', Object.assign({}, t, { [f]: v })); toast('Saved'); }
async function moveTask(id) {
  const t = DB.tasks.find(x => x.id === id), d = UI.day || today();
  await Store.upsert('tasks', Object.assign({}, t, { date: d, dueDate: t.dueDate && t.dueDate < d ? d : t.dueDate, notes: t.notes ? t.notes : '' }));
  toast('Moved to ' + shortDate(d)); render();
}
async function carryOver() {
  const d = UI.day || today();
  const list = DB.tasks.filter(x => x.date < d && x.status !== 'Completed');
  if (!list.length) return;
  if (!await confirmBox('Bring ' + list.length + ' unfinished task' + (list.length === 1 ? '' : 's') + ' forward?', 'They move onto ' + longDate(d) + '. Their due dates stay the same, so late ones still show as overdue.', 'Bring forward')) return;
  await Store.upsertMany('tasks', list.map(t => Object.assign({}, t, { date: d })));
  toast('Moved ' + list.length + ' task' + (list.length === 1 ? '' : 's')); render();
}
async function delTask(id) {
  const t = DB.tasks.find(x => x.id === id);
  if (!await confirmBox('Delete this task?', t.task)) return;
  await Store.remove('tasks', id); toast('Task deleted'); render();
}
function openTaskModal(id) {
  const d = UI.day || today();
  const t = id ? DB.tasks.find(x => x.id === id) : newTask({ date: d, dueDate: d });
  openModal(`${modalHead(id ? 'Edit task' : 'New task')}
    <input type="hidden" id="mId" value="${esc(id || '')}">
    <div class="field"><label>Task</label><input class="input" id="mTask" value="${esc(t.task)}" placeholder="What needs doing?"></div>
    <div class="f2">
      <div class="field"><label>Category</label><input class="input" id="mCat" list="mCats" value="${esc(t.category)}"><datalist id="mCats">${[...new Set([...TASK_CATS, ...DB.tasks.map(x => x.category)])].map(c => `<option value="${esc(c)}">`).join('')}</datalist></div>
      <div class="field"><label>Priority</label><select class="input" id="mPri">${['High', 'Medium', 'Low'].map(p => `<option ${p === t.priority ? 'selected' : ''}>${p}</option>`).join('')}</select></div>
      <div class="field"><label>Task date</label><input class="input" type="date" id="mDate" value="${esc(t.date)}"></div>
      <div class="field"><label>Due date</label><input class="input" type="date" id="mDue" value="${esc(t.dueDate)}"></div>
    </div>
    <div class="field"><label>Notes</label><textarea class="input" id="mNotes" rows="3">${esc(t.notes)}</textarea></div>
    ${id ? '' : `<label class="row small" style="margin-top:12px;gap:8px"><input type="checkbox" class="chk" id="mRep" onchange="$('repBox').classList.toggle('hide',!this.checked)"> Repeat across several days (e.g. Mon–Fri)</label>
    <div class="repeat hide" id="repBox">
      <div class="small muted">The task date is the start. Each matching day gets its own copy, due that day.</div>
      <div class="f2" style="margin-top:8px"><div><label class="fl">Through</label><input class="input" type="date" id="mEnd" value="${esc(addDays(d, 4))}"></div>
        <div><label class="fl">Days</label><div class="days" id="mDays">${[[1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri'], [6, 'Sat'], [0, 'Sun']].map(([v, l]) => `<label><input type="checkbox" value="${v}" ${v >= 1 && v <= 5 ? 'checked' : ''}> ${l}</label>`).join('')}</div></div></div>
    </div>`}
    ${modalFoot('saveTask()', id ? 'Save' : 'Add task')}`);
}
async function saveTask() {
  const task = $('mTask').value.trim(); if (!task) return toast('Type a task first');
  const id = $('mId').value, base = id ? DB.tasks.find(x => x.id === id) : newTask({});
  const row = Object.assign({}, base, { task, category: $('mCat').value.trim() || 'Other', priority: $('mPri').value, date: $('mDate').value || today(), dueDate: $('mDue').value, notes: $('mNotes').value });
  if (!id && $('mRep') && $('mRep').checked) {
    const days = [...document.querySelectorAll('#mDays input:checked')].map(i => +i.value);
    const end = $('mEnd').value; const out = [];
    for (let cur = row.date; end && cur <= end && out.length < 120; cur = addDays(cur, 1)) if (days.includes(parseYmd(cur).getDay())) out.push(newTask(Object.assign({}, row, { id: uid(), date: cur, dueDate: cur })));
    if (!out.length) return toast('No matching days in that range');
    closeModal(); await Store.upsertMany('tasks', out); toast('Added ' + out.length + ' tasks'); render(); return;
  }
  closeModal(); await Store.upsert('tasks', row); toast(id ? 'Task saved' : 'Task added'); render();
}

/* ---------- SOD / EOD messages ---------- */
function genMsg(type) {
  const d = UI.day || today(), mgr = cfg.manager ? ' ' + cfg.manager : '';
  const list = DB.tasks.filter(x => x.date === d).sort(sortTasks);
  const overdue = DB.tasks.filter(isOverdue);
  let m = '';
  if (type === 'SOD') {
    m = `Good afternoon${mgr}! 🌿\n\nHere's my Start of Day (SOD) focus list for ${cfg.studio} — ${dmy(d)}${cfg.shift ? '\n🕑 Shift: ' + cfg.shift + ' (Melbourne time)' : ''}\n\n🌅 TODAY'S FOCUS\n`;
    if (!list.length) m += '• No tasks scheduled yet.\n';
    list.forEach(t => { m += (t.status === 'Completed' ? '✅ ' : '☐ ') + t.task + (t.priority === 'High' ? ' (priority)' : '') + '\n'; if (t.notes) m += '   📝 ' + String(t.notes).replace(/\n/g, '\n      ') + '\n'; });
    const late = overdue.filter(t => t.date !== d);
    if (late.length) { m += '\n⏳ CARRIED OVER\n'; late.forEach(t => m += '☐ ' + t.task + ' (due ' + dmy(t.dueDate) + ')\n'); }
    m += `\n📊 SUMMARY\n• Total tasks: ${list.length}\n• High priority: ${list.filter(t => t.priority === 'High').length}\n• Overdue: ${overdue.length}\n`;
    m += `\nPlease let me know if there are any other priorities you'd like me to focus on this afternoon.\n\nHave a great afternoon! 😊\n${cfg.me}`;
  } else {
    const done = list.filter(t => t.status === 'Completed'), left = list.filter(t => t.status !== 'Completed');
    const pct = list.length ? Math.round(done.length / list.length * 100) : 0;
    const bl = (arr, empty) => arr.length ? arr.map(t => '• ' + t.task + (t.notes ? '\n   📝 ' + String(t.notes).replace(/\n/g, '\n      ') : '')).join('\n') + '\n' : '• ' + empty + '\n';
    m = `Hi${mgr},\n\n🌙 END OF DAY (EOD) — ${dmy(d)}\n\n✅ DONE\n${bl(done, 'No tasks completed today.')}\n🔄 STILL TO BE DONE\n${bl(left, 'Nothing outstanding.')}`;
    m += `\n📊 Completion: ${pct}% (${done.length} of ${list.length})\n• Overdue: ${overdue.length}\n`;
    m += `\nPlease let me know if there's anything you'd like me to prioritise in my next shift.\n\nHave a great evening! 😊\n${cfg.me}`;
  }
  UI.msg = m; UI.msgType = type; renderTasks();
}
async function sendMsg(via, btn) {
  const body = ($('msgBox').value || '').trim();
  if (!body) return toast('Generate an SOD or EOD first');
  const type = UI.msgType || (/end of day|eod/i.test(body) ? 'EOD' : 'SOD');
  if (via === 'copy') copyText(body, type, btn);
  if (via === 'whatsapp') window.open('https://wa.me/?text=' + encodeURIComponent(body), '_blank', 'noopener');
  if (via === 'email') location.href = 'mailto:' + encodeURIComponent(cfg.managerEmail || '') + '?subject=' + encodeURIComponent(type + ' · ' + dmy(UI.day || today()) + ' · ' + cfg.studio) + '&body=' + encodeURIComponent(body);
  const d = UI.day || today();
  const prev = DB.logs.find(l => l.date === d && l.type === type);
  await Store.upsert('logs', { id: prev ? prev.id : uid(), date: d, type, message: body, via, savedAt: new Date().toISOString() });
  if (via === 'log') toast(type + ' saved to the Tracker');
  renderTasks();
}

/* ================= TRACKER ================= */
function renderTracker() {
  if (!UI.trk) { const p = today().split('-'); UI.trk = { y: +p[0], m: +p[1] - 1 }; }
  const { y, m } = UI.trk, t = today();
  const first = new Date(y, m, 1).getDay(), dim = new Date(y, m + 1, 0).getDate();
  const mk = d => y + '-' + pad2(m + 1) + '-' + pad2(d);
  const monthTasks = DB.tasks.filter(x => x.date && x.date.startsWith(y + '-' + pad2(m + 1)));
  const mDone = monthTasks.filter(x => x.status === 'Completed').length;
  const mDays = new Set(monthTasks.map(x => x.date)).size;
  const mLogs = DB.logs.filter(l => l.date.startsWith(y + '-' + pad2(m + 1)));
  let cells = '';
  for (let i = 0; i < first; i++) cells += '<div class="cell blank"></div>';
  for (let d = 1; d <= dim; d++) {
    const k = mk(d), ts = DB.tasks.filter(x => x.date === k), c = ts.filter(x => x.status === 'Completed').length, p = ts.length - c;
    const s = DB.logs.some(l => l.date === k && l.type === 'SOD'), e = DB.logs.some(l => l.date === k && l.type === 'EOD');
    cells += `<button class="cell ${k === t ? 'today' : ''} ${k === UI.trkSel ? 'sel' : ''}" onclick="UI.trkSel='${k}';renderTracker()"><span class="dn">${d}</span>${s || e ? `<span class="se">${s ? 'S' : ''}${e ? 'E' : ''}</span>` : ''}
      ${ts.length ? `<div class="badges">${c ? `<span class="bd c">${c}</span>` : ''}${p ? `<span class="bd p">${p}</span>` : ''}</div>` : ''}</button>`;
  }
  $('main').innerHTML = `<div class="inner" style="max-width:1100px">
    ${modeBanner()}
    <div class="hero maroon">
      <div class="eyebrow">${esc(cfg.studio)}</div>
      <h1>SOD / EOD <em>Tracker</em></h1>
      <div class="sub">Every day, every task, every message you sent.</div>
      <div class="stats"><div><b>${mDays}</b><span>Days worked</span></div><div><b>${mDone}/${monthTasks.length}</b><span>Tasks done</span></div><div><b>${mLogs.filter(l => l.type === 'SOD').length}</b><span>SODs</span></div><div><b>${mLogs.filter(l => l.type === 'EOD').length}</b><span>EODs</span></div></div>
      <div class="row" style="margin-top:16px">
        <button class="btn ${UI.trkView === 'cal' ? 'tan' : ''}" onclick="UI.trkView='cal';renderTracker()">${I.cal} Calendar</button>
        <button class="btn ${UI.trkView === 'all' ? 'tan' : ''}" onclick="UI.trkView='all';renderTracker()">${I.list} All tasks</button>
        <button class="btn" onclick="openImportModal()">${I.down2} Paste an old SOD/EOD</button>
        <button class="btn" onclick="exportCsv()">${I.down2} Export CSV</button>
      </div>
    </div>
    ${UI.trkView === 'cal' ? `
    <div class="card">
      <div class="calnav"><button class="btn sm" onclick="stepMonth(-1)">${I.left}</button><div class="mlabel">${MONTHS[m]} ${y}</div><button class="btn sm" onclick="stepMonth(1)">${I.right}</button></div>
      <div class="dow">${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(x => `<div>${x}</div>`).join('')}</div>
      <div class="cal">${cells}</div>
      <div class="row small muted" style="justify-content:center;margin-top:12px;gap:14px"><span><span class="bd c">n</span> Done</span><span><span class="bd p">n</span> Not done</span><span><b style="color:var(--maroon)">S / E</b> SOD / EOD sent</span></div>
    </div>
    ${UI.trkSel ? dayPanel(UI.trkSel) : ''}` : allTasksPanel()}
  </div>`;
  const q = $('trkQ'); if (q) { q.oninput = e => { UI.trkQ = e.target.value; const pos = q.selectionStart; renderTracker(); const n = $('trkQ'); n.focus(); n.setSelectionRange(pos, pos); }; }
}
function stepMonth(n) { const t = UI.trk; t.m += n; if (t.m < 0) { t.m = 11; t.y--; } if (t.m > 11) { t.m = 0; t.y++; } renderTracker(); }
function dayPanel(k) {
  const ts = DB.tasks.filter(x => x.date === k).sort(sortTasks);
  const sod = DB.logs.find(l => l.date === k && l.type === 'SOD'), eod = DB.logs.find(l => l.date === k && l.type === 'EOD');
  return `<div class="card mt">
    <div class="row between"><h3>${I.cal} ${esc(longDate(k))}</h3><button class="btn sm primary" onclick="UI.day='${k}';UI.taskView='day';go('#/tasks')">Open this day in SOD / EOD</button></div>
    <div style="margin-top:8px">${ts.length ? ts.map(x => `<div class="task ${x.status === 'Completed' ? 'done' : ''}"><input type="checkbox" class="chk" ${x.status === 'Completed' ? 'checked' : ''} onchange="toggleTask('${jsq(x.id)}',this.checked)"><div class="grow"><div class="tt">${esc(x.task)}</div><div class="meta"><span class="pill pri-${esc(x.priority)}">${esc(x.priority)}</span><span class="pill">${esc(x.category)}</span>${x.notes ? `<span class="small muted">📝 ${esc(x.notes)}</span>` : ''}</div></div><button class="icon" title="Edit" onclick="openTaskModal('${jsq(x.id)}')">${I.edit}</button><button class="icon" title="Delete" onclick="delTask('${jsq(x.id)}')">${I.trash}</button></div>`).join('') : '<div class="empty">No tasks recorded this day.</div>'}</div>
    ${sod ? `<details class="raw"><summary>SOD message · ${esc(timeOf(sod.savedAt))}</summary><pre>${esc(sod.message)}</pre></details>` : ''}
    ${eod ? `<details class="raw"><summary>EOD message · ${esc(timeOf(eod.savedAt))}</summary><pre>${esc(eod.message)}</pre></details>` : ''}
    ${!sod && !eod ? '<div class="small muted" style="margin-top:10px">No SOD or EOD saved for this day.</div>' : ''}
  </div>`;
}
function allTasksPanel() {
  const q = UI.trkQ.toLowerCase();
  const rows = DB.tasks.filter(x => (UI.trkFilter === 'all' || statusOf(x) === UI.trkFilter) && (!q || (x.task + ' ' + x.notes + ' ' + x.category).toLowerCase().includes(q)))
    .sort((a, b) => String(b.date).localeCompare(String(a.date)) || sortTasks(a, b));
  return `<div class="card">
    <div class="row between"><h3>${I.list} All tasks · ${rows.length}</h3><div class="search" style="min-width:240px">${I.search}<input class="input" id="trkQ" placeholder="Search tasks or notes…" value="${esc(UI.trkQ)}"></div></div>
    <div class="chips" style="margin:12px 0">${[['all', 'All'], ['Completed', 'Completed'], ['Pending', 'Pending'], ['Overdue', 'Overdue']].map(([k, l]) => `<button class="chip ${UI.trkFilter === k ? 'active' : ''}" onclick="UI.trkFilter='${k}';renderTracker()">${l}</button>`).join('')}</div>
    <div class="tablewrap"><table style="min-width:720px"><tr><th>Date</th><th>Task</th><th>Category</th><th>Priority</th><th>Status</th><th>Notes</th></tr>
    ${rows.slice(0, 400).map(x => `<tr class="click" onclick="openTaskModal('${jsq(x.id)}')"><td style="white-space:nowrap">${esc(dmy(x.date))}</td><td><b style="font-weight:600">${esc(x.task)}</b></td><td>${esc(x.category)}</td><td><span class="pill pri-${esc(x.priority)}">${esc(x.priority)}</span></td><td><span class="pill ${statusOf(x) === 'Completed' ? 'ok' : statusOf(x) === 'Overdue' ? 'bad' : 'warn'}">${statusOf(x)}</span></td><td class="small muted">${esc(x.notes)}</td></tr>`).join('') || '<tr><td colspan="6"><div class="empty">No tasks.</div></td></tr>'}
    </table></div></div>`;
}
function exportCsv() {
  const cols = ['date', 'task', 'category', 'priority', 'status', 'dueDate', 'completedAt', 'notes'];
  const q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  const csv = [cols.join(','), ...DB.tasks.slice().sort((a, b) => String(a.date).localeCompare(String(b.date))).map(t => cols.map(c => q(c === 'status' ? statusOf(t) : t[c])).join(','))].join('\n');
  download('kwc-tasks-' + today() + '.csv', csv, 'text/csv');
}
function download(name, text, type) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.appendChild(a); a.click(); a.remove();
}
/* Paste an SOD/EOD written elsewhere → tasks + saved message */
function openImportModal() {
  openModal(`${modalHead('Paste an SOD or EOD')}
    <div class="small muted" style="margin-top:6px">Paste a message you sent before. Every bullet or ☐/✅ line becomes a task on that date. Lines under a <b>DONE</b> or <b>COMPLETED</b> heading, or starting with ✅, are marked done.</div>
    <div class="f2"><div class="field"><label>Type</label><select class="input" id="mType"><option>SOD</option><option>EOD</option></select></div>
      <div class="field"><label>Date</label><input class="input" type="date" id="mDate" value="${today()}"></div></div>
    <div class="field"><label>Message</label><textarea class="input" id="mBody" rows="12" placeholder="Paste the full message here…"></textarea></div>
    ${modalFoot('runImport()', 'Import')}`);
  $('mBody').addEventListener('input', e => { const m = e.target.value.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/); if (m) $('mDate').value = m[3] + '-' + pad2(+m[2]) + '-' + pad2(+m[1]); if (/\beod\b|end of day/i.test(e.target.value)) $('mType').value = 'EOD'; });
}
async function runImport() {
  const text = $('mBody').value, d = $('mDate').value || today(), type = $('mType').value;
  if (!text.trim()) return toast('Paste a message first');
  let mode = type === 'EOD' ? 'done' : 'todo';
  const found = [];
  text.split(/\r?\n/).forEach(raw => {
    const line = raw.trim(); if (!line) return;
    const low = line.toLowerCase();
    const bare = line.replace(/^[^A-Za-z0-9]+/, '').trim();
    const isHeading = bare && bare === bare.toUpperCase() && /[A-Z]{3}/.test(bare) && bare.length < 40;
    const isItem = !isHeading && /^([-•*☐✅✔]|\d{1,2}[.)])\s*/.test(line);
    if (!isItem) {
      if (/still to|not done|ongoing|outstanding|tomorrow|to do|focus|carried|pending/.test(low)) mode = 'todo';
      else if (/done|completed/.test(low)) mode = 'done';
      return;
    }
    if (/^\s*📝/.test(line) || /total tasks|high priority|overdue:|completion/i.test(low)) return;
    const name = line.replace(/^([-•*☐✅✔]|\d{1,2}[.)])\s*/, '').replace(/\*/g, '').replace(/\s*\((priority|due [^)]*)\)\s*$/i, '').trim();
    if (!name || name.length < 2) return;
    found.push({ name, done: line.startsWith('✅') || line.startsWith('✔') || mode === 'done' });
  });
  const existing = DB.tasks.filter(x => x.date === d);
  const rows = [];
  found.forEach(f => {
    const hit = existing.find(x => x.task.toLowerCase() === f.name.toLowerCase()) || rows.find(x => x.task.toLowerCase() === f.name.toLowerCase());
    if (hit) { if (f.done && hit.status !== 'Completed') rows.push(Object.assign({}, hit, { status: 'Completed', completedAt: new Date().toISOString() })); return; }
    rows.push(newTask({ task: f.name, date: d, dueDate: d, category: 'Other', priority: 'Medium', status: f.done ? 'Completed' : 'Pending', completedAt: f.done ? new Date().toISOString() : '' }));
  });
  closeModal();
  if (rows.length) await Store.upsertMany('tasks', rows);
  const prev = DB.logs.find(l => l.date === d && l.type === type);
  await Store.upsert('logs', { id: prev ? prev.id : uid(), date: d, type, message: text.trim(), via: 'import', savedAt: new Date().toISOString() });
  const p = d.split('-'); UI.trk = { y: +p[0], m: +p[1] - 1 }; UI.trkSel = d; UI.trkView = 'cal';
  toast(type + ' imported: ' + rows.length + ' task' + (rows.length === 1 ? '' : 's')); renderTracker();
}

/* ================= SETTINGS ================= */
function renderSettings() {
  const tzs = ['Australia/Melbourne', 'Australia/Sydney', 'Australia/Brisbane', 'Australia/Adelaide', 'Australia/Perth', 'Asia/Manila'];
  $('main').innerHTML = `<div class="inner" style="max-width:900px">
    <div class="hero"><div class="eyebrow">KWC Hub</div><h1><em>Settings</em></h1><div class="sub">Your details, and where your data is saved.</div></div>
    <div class="card">
      <h3>${I.info} Your details</h3>
      <div class="f2">
        <div class="field"><label>Studio name</label><input class="input" id="sStudio" value="${esc(cfg.studio)}"></div>
        <div class="field"><label>Your name (signs SOD / EOD)</label><input class="input" id="sMe" value="${esc(cfg.me)}"></div>
        <div class="field"><label>Manager's first name (greeting)</label><input class="input" id="sMgr" value="${esc(cfg.manager)}" placeholder="e.g. ____"></div>
        <div class="field"><label>Manager's email (for Email button)</label><input class="input" id="sMgrEmail" value="${esc(cfg.managerEmail)}" placeholder="name@…"></div>
        <div class="field"><label>Your shift (shown on your SOD)</label><input class="input" id="sShift" value="${esc(cfg.shift || '')}" placeholder="e.g. 2:00–6:00 PM"></div>
        <div class="field"><label>Studio time zone (sets "today")</label><select class="input" id="sTz">${[...new Set([cfg.tz, ...tzs])].map(z => `<option ${z === cfg.tz ? 'selected' : ''}>${z}</option>`).join('')}</select></div>
      </div>
      <div class="row" style="justify-content:flex-end;margin-top:16px"><button class="btn primary" onclick="saveDetails()">Save details</button></div>
    </div>

    <div class="card mt">
      <div class="row between"><h3>${I.shield} Google Sheet connection</h3><span class="pill ${isSheet() ? 'ok' : 'warn'}">${isSheet() ? 'Connected' : 'Browser only'}</span></div>
      <div class="small muted" style="margin-top:6px;line-height:1.7">Follow <b>Step 3</b> in the README on GitHub to get these two values. They are saved only in this browser, never in GitHub. Enter them once on each device you use.</div>
      <div class="field"><label>Apps Script web app URL</label><input class="input" id="sApi" value="${esc(cfg.api)}" placeholder="https://script.google.com/macros/s/…/exec"></div>
      <div class="field"><label>App PIN</label><input class="input" id="sPin" type="password" value="${esc(cfg.pin)}" placeholder="The APP_PIN you set in Apps Script" autocomplete="off"></div>
      <div class="row" style="justify-content:flex-end;margin-top:16px;gap:8px">
        ${isSheet() ? '<button class="btn danger" onclick="disconnect()">Disconnect</button>' : ''}
        <button class="btn" onclick="testConn()">Test connection</button>
        <button class="btn primary" onclick="connect()">Save &amp; connect</button>
      </div>
    </div>

    <div class="card mt">
      <h3>${I.down2} Backup &amp; move data</h3>
      <div class="small muted" style="margin-top:6px">Download a full backup (includes passwords, so keep it somewhere safe). Restoring copies a backup into wherever you're saving now.</div>
      <div class="row" style="margin-top:14px;gap:8px">
        <button class="btn" onclick="backup()">${I.down2} Download backup</button>
        <label class="btn">${I.up} Restore from backup<input type="file" accept=".json" class="hide" onchange="restore(this.files[0])"></label>
        ${isSheet() && recall(DB_KEY) ? '<button class="btn tan" onclick="uploadLocal()">Copy browser data into the Sheet</button>' : ''}
      </div>
    </div>
  </div>`;
}
function saveDetails() {
  Object.assign(cfg, { studio: $('sStudio').value.trim() || DEFAULTS.studio, me: $('sMe').value.trim(), manager: $('sMgr').value.trim(), managerEmail: $('sMgrEmail').value.trim(), shift: $('sShift').value.trim(), tz: $('sTz').value });
  store(CFG_KEY, cfg); UI.day = null; toast('Details saved'); renderSettings();
}
async function testConn() {
  const old = { api: cfg.api, pin: cfg.pin };
  cfg.api = $('sApi').value.trim(); cfg.pin = $('sPin').value;
  try { const d = await api('ping'); toast('Connected ✓ ' + (d && d.sheet ? d.sheet : '')); }
  catch (e) { toast('Not connected: ' + e.message); }
  finally { Object.assign(cfg, old); }
}
async function connect() {
  const apiUrl = $('sApi').value.trim(), pin = $('sPin').value;
  if (!/^https:\/\/script\.google\.com\//.test(apiUrl)) return toast('Paste the Apps Script URL that ends in /exec');
  if (!pin) return toast('Enter your PIN');
  const old = { api: cfg.api, pin: cfg.pin };
  cfg.api = apiUrl; cfg.pin = pin;
  try { await api('ping'); }
  catch (e) { Object.assign(cfg, old); return toast('Not connected: ' + e.message); }
  store(CFG_KEY, cfg); UI.secrets = {};
  toast('Connected. Loading your data…');
  await Store.load(); renderSettings();
}
async function disconnect() {
  if (!await confirmBox('Disconnect the Google Sheet?', 'Your data stays in the Sheet. This browser goes back to its own browser-only data.', 'Disconnect')) return;
  cfg.api = ''; cfg.pin = ''; store(CFG_KEY, cfg); UI.secrets = {};
  await Store.load(); renderSettings(); toast('Disconnected');
}
async function backup() {
  const out = { app: 'KWC Hub', exported: new Date().toISOString(), data: {} };
  try {
    if (isSheet()) { toast('Preparing backup…'); out.data = await api('exportAll'); }
    else TABLES.forEach(t => out.data[t] = DB[t]);
    download('kwc-hub-backup-' + today() + '.json', JSON.stringify(out, null, 2), 'application/json');
  } catch (e) { toast(e.message); }
}
async function restore(file) {
  if (!file) return;
  let j; try { j = JSON.parse(await file.text()); } catch (e) { return toast('That file is not a KWC Hub backup'); }
  const data = j.data || j;
  if (!await confirmBox('Restore this backup?', 'Items with the same ID are replaced. Everything else is kept.', 'Restore')) return;
  await pushAll(data); toast('Backup restored'); render();
}
async function uploadLocal() {
  const d = recall(DB_KEY); if (!d) return toast('No browser data found');
  if (!await confirmBox('Copy browser data into the Sheet?', 'Everything saved in this browser is added to your Google Sheet. Items with the same ID are replaced.', 'Copy')) return;
  await pushAll(d); toast('Browser data copied into the Sheet');
}
async function pushAll(data) {
  for (const t of TABLES) { const rows = (data[t] || []).map(r => { r = Object.assign({}, r); delete r.hasPassword; if (t === 'accounts' && r.password === undefined) r.password = '__KEEP__'; return r; }); if (rows.length) await Store.upsertMany(t, rows); }
  await Store.load();
}
I.up = sv('<path d="M12 21V9M7 14l5-5 5 5M5 3h14"/>');

/* label table cells from their column headings, so phone cards show "Client: …" */
function labelTables(root) {
  (root || document).querySelectorAll('table.resp').forEach(t => {
    const heads = [...t.querySelectorAll('thead th')].map(th => th.textContent.trim());
    if (!heads.length) return;
    t.querySelectorAll('tbody tr').forEach(tr => [...tr.cells].forEach((td, i) => { if (!td.hasAttribute('data-label')) td.setAttribute('data-label', heads[i] || ''); }));
  });
}
new MutationObserver(() => labelTables($('main'))).observe(document.getElementById('main'), { childList: true, subtree: true });

/* ---------- keep open tabs in step ----------
   Fees, Attendance and the Hub often sit in separate tabs. A change made in one tab
   (e.g. Fees adding a line to today's task) must show in the others, and an older
   tab must never save its stale copy over it. */
const typing = () => { const a = document.activeElement; return a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && !$('modalRoot').innerHTML; };
window.addEventListener('storage', e => {
  if (e.key !== DB_KEY || isSheet() || !e.newValue) return;
  try { const d = JSON.parse(e.newValue); TABLES.forEach(t => DB[t] = (d[t] || []).map(r => normalise(t, r))); } catch (err) { return; }
  if (!typing() && !$('modalRoot').innerHTML) render();
});
let _lastLoad = Date.now();
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState !== 'visible' || !isSheet() || Date.now() - _lastLoad < 15000 || Sync.list().length) return;
  _lastLoad = Date.now();
  try { await Store.load(); if (!typing() && !$('modalRoot').innerHTML) render(); } catch (e) {}
});

/* ================= BOOT ================= */
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });
async function boot() {
  parseHash();
  try { await Store.load(); }
  catch (e) {
    $('app').classList.add('full');
    $('main').innerHTML = `<div class="inner"><div class="card" style="border-left:4px solid var(--bad)"><h3 style="color:var(--bad)">${I.info} Couldn't reach your Google Sheet</h3>
      <div class="small" style="margin:10px 0;padding:10px 12px;background:var(--badSoft);border-radius:10px">${esc(e.message || e)}</div>
      <div class="small muted" style="line-height:1.7">• Check the Apps Script URL and PIN in Settings.<br>• After changing Code.gs, deploy a <b>New version</b> (Deploy → Manage deployments → Edit).</div>
      <div class="row" style="margin-top:14px"><button class="btn primary" onclick="boot()">Try again</button><a class="btn" href="#/settings" onclick="setTimeout(renderSettings,0)">Open Settings</a></div></div></div>`;
    return;
  }
  render(true);
}
boot();
