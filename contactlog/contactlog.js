/* =====================================================
   KWC Contact Log
   Who contacted which client, why, and what happened.
   If KWC Hub is connected to its Google Sheet (Hub → Settings), entries
   are saved to the "Contact Log" tab of that Sheet, shared by every
   connected computer. Otherwise they stay in this browser only.
   Client names never reach GitHub either way.
   ===================================================== */
'use strict';

const KEY = 'kwc_contactlog_v1';      // [entry]  (browser copy / offline cache)
const PEND_KEY = 'kwc_contactlog_pending_v1';   // queued Sheet saves
const MIG_KEY = 'kwc_contactlog_migrated_v1';   // browser entries already copied to the Sheet
const STAFF_KEY = 'kwc_contactlog_staff_v1';

// Starting reasons. Fixed ids so two computers setting up at once don't make duplicates.
const DEFAULT_REASONS = [['r-followup', 'Follow-up'], ['r-membership', 'Membership offer'], ['r-leads', 'New leads offer'], ['r-orientation', 'Orientation confirmation'], ['r-payment', 'Failed payment']]
  .map(([id, name], i) => ({ id, name, order: i + 1 }));
const REASON_KEY = 'kwc_contactlog_reasons_v1';
const STATUSES = [
  { id: 'replied', label: 'Replied', color: 'var(--ok)' },
  { id: 'awaiting', label: 'Awaiting reply', color: 'var(--warn)' },
  { id: 'followup', label: 'Follow-up needed', color: 'var(--bad)' },
  { id: 'noresp', label: 'No response', color: 'var(--navy-3)' },
];
const ST = Object.fromEntries(STATUSES.map(s => [s.id, s]));

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = s => String(s || '').toLowerCase().replace(/[^a-z]/g, '');

function readJSON(k, d) { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } }
function writeJSON(k, v) {
  try { localStorage.setItem(k, JSON.stringify(v)); return true; }
  catch (e) { toast('This browser is out of space. Export to Excel and delete old entries.'); return false; }
}

/* ---------- dates ('YYYY-MM-DD') ---------- */
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DOWL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const p2 = n => String(n).padStart(2, '0');
const ymd = (y, m, d) => y + '-' + p2(m) + '-' + p2(d);
const utc = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
const addDays = (s, n) => { const d = new Date(utc(s) + n * 864e5); return ymd(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()); };
const today = () => { const d = new Date(); return ymd(d.getFullYear(), d.getMonth() + 1, d.getDate()); };
const fmtLong = s => { const [y, m, d] = s.split('-').map(Number); return DOWL[new Date(utc(s)).getUTCDay()] + ' ' + d + ' ' + MON[m - 1] + ' ' + y; };
const fmtNum = s => { if (!s) return ''; const [y, m, d] = s.split('-'); return d + '/' + m + '/' + y; };
const monIdx = t => { const i = MON.findIndex(m => String(t || '').toLowerCase().startsWith(m.toLowerCase())); return i < 0 ? 0 : i + 1; };
function cellDate(v) {
  if (v === '' || v == null) return '';
  if (typeof v === 'number' && v > 1000 && window.XLSX) { const p = XLSX.SSF.parse_date_code(v); return p ? ymd(p.y, p.m, p.d) : ''; }
  if (v instanceof Date && !isNaN(v)) return ymd(v.getFullYear(), v.getMonth() + 1, v.getDate());
  const s = String(v).trim(); let m;
  if ((m = s.match(/^(\d{4})-(\d{2})-(\d{2})/))) return ymd(+m[1], +m[2], +m[3]);
  if ((m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})/))) return ymd(m[3].length === 2 ? 2000 + +m[3] : +m[3], +m[2], +m[1]);
  if ((m = s.match(/(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4})/)) && monIdx(m[2])) return ymd(+m[3], monIdx(m[2]), +m[1]);
  return '';
}
function dayWord(d) {
  const t = today();
  if (d === t) return 'Today';
  if (d === addDays(t, -1)) return 'Yesterday';
  if (d === addDays(t, 1)) return 'Tomorrow';
  return '';
}

/* ---------- state ---------- */
const S = {
  log: readJSON(KEY, []),
  reasonList: readJSON(REASON_KEY, null) || DEFAULT_REASONS.slice(),
  staff: readJSON(STAFF_KEY, []),
  date: today(),          // selected day, or 'all'
  status: '', reason: '', by: '', q: '',
  sort: { key: 'time', dir: -1 },
};
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
function save() { writeJSON(KEY, S.log); }

/* ---------- Google Sheet (same connection as KWC Hub) ---------- */
const hubCfg = () => readJSON('kwc_cfg', {});
const isSheet = () => { const c = hubCfg(); return !!(c.api && c.pin); };
const SHEET_FIELDS = ['id', 'date', 'at', 'client', 'by', 'reason', 'status', 'notes', 'created', 'updated'];
const toRow = e => Object.assign(Object.fromEntries(SHEET_FIELDS.map(k => [k, e[k] ?? ''])), { status: ST[e.status] ? ST[e.status].label : e.status });
const fromRow = r => ({ id: r.id, date: cellDate(r.date), at: String(r.at || '').slice(0, 5), client: r.client || '', by: r.by || '', reason: r.reason || '', status: matchStatus(r.status), notes: r.notes || '', created: r.created || '', updated: r.updated || '' });
async function api(action, payload) {
  const c = hubCfg();
  const res = await fetch(c.api, { method: 'POST', body: JSON.stringify(Object.assign({ action, pin: c.pin }, payload || {})) });
  let j; try { j = await res.json(); } catch (e) { throw new Error('The Google Sheet did not answer. Check the Apps Script URL in KWC Hub Settings'); }
  if (!j.ok) throw new Error(j.error || 'Request failed');
  return j.data;
}
const Sync = {
  state: 'local',      // local | loading | ok | error
  err: '',
  busy: false,
  list: () => readJSON(PEND_KEY, []),
  set: l => writeJSON(PEND_KEY, l),
  send: op => op.op === 'remove' ? api('remove', { table: op.table || 'contacts', id: op.id }) : api('upsertMany', { table: op.table || 'contacts', rows: op.rows }),
  async save(op) {
    if (!isSheet()) return;
    this.set(this.list().concat([op]));
    await this.flush();
  },
  async flush() {
    if (this.busy) return false;
    this.busy = true;
    try {
      let l = this.list();
      while (l.length) {
        try { await this.send(l[0]); l = this.list(); l.shift(); this.set(l); }
        catch (e) { this.fail(e); return false; }
      }
      this.state = 'ok'; this.err = ''; renderSync();
      return true;
    } finally { this.busy = false; }
  },
  fail(e) { this.state = 'error'; this.err = String((e && e.message) || e).replace(/\.$/, ''); renderSync(); },
  apply() {           // put changes not yet saved back on top of what the Sheet returned
    this.list().forEach(op => {
      if (op.table === 'contactreasons') {
        if (op.op === 'remove') S.reasonList = S.reasonList.filter(x => x.id !== op.id);
        else op.rows.forEach(r => { const n = reasonFromRow(r), i = S.reasonList.findIndex(x => x.id === n.id); if (i >= 0) S.reasonList[i] = n; else S.reasonList.push(n); });
        return;
      }
      if (op.op === 'remove') S.log = S.log.filter(x => x.id !== op.id);
      else op.rows.forEach(r => { const n = fromRow(r), i = S.log.findIndex(x => x.id === n.id); if (i >= 0) S.log[i] = n; else S.log.push(n); });
    });
  },
};
const reasonFromRow = r => ({ id: r.id, name: String(r.name || '').trim(), order: Number(r.order) || 99 });
const reasons = () => S.reasonList.slice().sort((a, b) => a.order - b.order).map(r => r.name).filter(Boolean);
function saveReasons(rows) { writeJSON(REASON_KEY, S.reasonList); return rows && Sync.save({ op: 'upsertMany', table: 'contactreasons', rows: rows.map(r => ({ ...r, updated: new Date().toISOString() })) }); }
function upsertEntries(list) { save(); return Sync.save({ op: 'upsertMany', rows: list.map(toRow) }); }
function removeEntry(id) { save(); return Sync.save({ op: 'remove', id }); }

async function loadSheet(quiet) {
  if (!isSheet()) { Sync.state = 'local'; renderSync(); return; }
  if (Sync.busy) return;
  if (!quiet) { Sync.state = 'loading'; renderSync(); }
  try {
    const [rows, rrows] = await Promise.all([api('list', { table: 'contacts' }), api('list', { table: 'contactreasons' })]);
    const rs = rrows.map(reasonFromRow).filter(r => r.id && r.name);
    if (rs.length) S.reasonList = rs;
    else if (!Sync.list().some(op => op.table === 'contactreasons')) Sync.set(Sync.list().concat([{ op: 'upsertMany', table: 'contactreasons', rows: S.reasonList.map(r => ({ ...r, updated: new Date().toISOString() })) }]));
    const sheet = rows.map(fromRow).filter(e => e.id && e.date);
    if (!localStorage.getItem(MIG_KEY) || (!sheet.length && S.log.length)) {   // first time, or an empty Sheet: copy this browser's contacts up instead of wiping them
      const have = new Set(sheet.map(e => e.id)), extra = S.log.filter(e => !have.has(e.id));
      localStorage.setItem(MIG_KEY, new Date().toISOString());
      if (extra.length) { Sync.set(Sync.list().concat([{ op: 'upsertMany', rows: extra.map(toRow) }])); toast(`Copying ${extra.length} contact${extra.length === 1 ? '' : 's'} from this browser to the Google Sheet`); }
    }
    S.log = sheet;
    Sync.apply();
    save(); writeJSON(REASON_KEY, S.reasonList);
    Sync.state = 'ok'; Sync.err = '';
    if (Sync.list().length) await Sync.flush();
  } catch (e) { Sync.fail(e); }
  if (!(document.activeElement && document.activeElement.closest('#main input, #main select'))) render();
  renderSync();
}
function renderSync() {
  const el = $('#sync'); if (!el) return;
  const n = Sync.list().length, old = /unknown (action|table)/i.test(Sync.err);
  const map = {
    local: ['', 'This browser only', 'Not connected to the Google Sheet. Connect it in KWC Hub → Settings.'],
    loading: ['', 'Loading…', ''],
    ok: ['ok', 'Google Sheet', 'Saved to the Contact Log tab of the Hub\'s Google Sheet. Click to refresh.'],
    error: ['bad', n ? `${n} not saved` : 'Sheet error', 'Click to retry. Google Sheet said: ' + Sync.err],
  }[Sync.state];
  el.className = 'sync ' + map[0]; el.title = map[2];
  el.innerHTML = `<i></i><span>${esc(map[1])}</span>`;
  const b = $('#syncNote');
  if (b) b.innerHTML = Sync.state !== 'error' ? '' : `<div class="privacy mt warn-box">${LOCK}<div>${n
    ? `<b>${n} change${n === 1 ? ' is' : 's are'} not saved to the Google Sheet yet.</b> They're kept in this browser and will be sent when the Sheet answers.`
    : '<b>Could not load the Google Sheet.</b> Showing the last copy saved in this browser.'}
    ${old ? '<br><b>Fix:</b> your Sheet script is an older version. Open Apps Script, paste the latest <b>Code.gs</b> from GitHub, then <b>Deploy → Manage deployments → Edit → Version: New version → Deploy</b>.' : ''}
    <div class="small muted">Google Sheet said: ${esc(Sync.err)}</div>
    <button class="btn sm navy" style="margin-top:8px" onclick="retrySync()">Retry</button></div></div>`;
}
async function retrySync() { if (Sync.list().length && await Sync.flush()) toast('Saved to the Google Sheet'); await loadSheet(); }

function rememberStaff(n) {
  n = String(n || '').trim(); if (!n) return;
  if (!S.staff.some(s => s.toLowerCase() === n.toLowerCase())) { S.staff.push(n); S.staff.sort(); writeJSON(STAFF_KEY, S.staff); }
}
function matchReason(t) {
  const n = norm(t); if (!n) return '';
  const own = reasons().find(r => norm(r) === n); if (own) return own;
  if (/lead|newlink/.test(n)) return 'New leads offer';
  if (/member/.test(n)) return 'Membership offer';
  if (/orient/.test(n)) return 'Orientation confirmation';
  if (/fail|payment|declin/.test(n)) return 'Failed payment';
  if (/follow/.test(n)) return 'Follow-up';
  return String(t).trim();
}
function matchStatus(t) {
  const n = norm(t);
  if (/^repl|^result|^answered|^done/.test(n)) return 'replied';
  if (/await|waiting|pending|sent/.test(n)) return 'awaiting';
  if (/follow/.test(n)) return 'followup';
  if (/^no|none|unanswer/.test(n)) return 'noresp';
  return 'awaiting';
}

/* ---------- toast ---------- */
let tt;
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 3200); }

/* ---------- filtering ---------- */
function onDay() { return S.date === 'all' ? S.log.slice() : S.log.filter(e => e.date === S.date); }
function filtered() {
  const q = S.q.toLowerCase();
  let list = onDay().filter(e =>
    (!S.status || e.status === S.status) &&
    (!S.reason || e.reason === S.reason) &&
    (!S.by || e.by === S.by) &&
    (!q || [e.client, e.by, e.reason, e.notes].join(' ').toLowerCase().includes(q)));
  const { key, dir } = S.sort;
  const val = e => key === 'time' ? (e.date + ' ' + (e.at || '')) : key === 'status' ? STATUSES.findIndex(s => s.id === e.status) : String(e[key] || '').toLowerCase();
  return list.sort((a, b) => (val(a) > val(b) ? 1 : val(a) < val(b) ? -1 : 0) * dir);
}

/* ---------- views ---------- */
function render() {
  const day = onDay();
  const word = S.date === 'all' ? '' : dayWord(S.date);
  const title = S.date === 'all' ? 'All contacts' : (word ? `${word}<em>, ${esc(fmtLong(S.date).replace(/^\w+ /, ''))}</em>` : esc(fmtLong(S.date)));
  const t = today();
  const seg = [['Yesterday', addDays(t, -1)], ['Today', t], ['Tomorrow', addDays(t, 1)]];
  const custom = S.date !== 'all' && !seg.some(s => s[1] === S.date);
  const counts = Object.fromEntries(STATUSES.map(s => [s.id, day.filter(e => e.status === s.id).length]));
  const list = filtered();
  const byStaff = [...new Set(S.log.map(e => e.by).filter(Boolean))].sort();

  $('#main').innerHTML = `
  <section class="hero"><div class="hero-in">
    <div class="eyebrow">Contact log</div>
    <h1>${title}</h1>
    <p>${day.length ? `${day.length} contact${day.length === 1 ? '' : 's'} logged${S.date === 'all' ? ' in total' : ' for this day'}.` : 'Nothing logged for this day yet.'}</p>
    <div class="datebar">
      ${S.date !== 'all' ? `<button class="arrow" title="Previous day" onclick="shiftDay(-1)">‹</button>` : ''}
      <div class="seg">${seg.map(([l, d]) => `<button class="${S.date === d ? 'on' : ''}" onclick="setDate('${d}')">${l}</button>`).join('')}
        <button class="${S.date === 'all' ? 'on' : ''}" onclick="setDate('all')">All dates</button></div>
      ${S.date !== 'all' ? `<button class="arrow" title="Next day" onclick="shiftDay(1)">›</button>` : ''}
      <label class="pick ${custom ? 'on' : ''}">Pick a date <input type="date" value="${S.date === 'all' ? '' : S.date}" onchange="if(this.value)setDate(this.value)"></label>
    </div>
  </div></section>

  <div class="lift grid g4">
    ${STATUSES.map(s => `<div class="card kpi click ${S.status === s.id ? 'sel' : ''}" onclick="setStatus('${s.id}')" title="Show only ${s.label}">
      <div class="lbl"><span class="dot" style="background:${s.color}"></span>${s.label}</div>
      <div class="v">${counts[s.id]}</div>
      <div class="d">${day.length ? Math.round(counts[s.id] / day.length * 100) + '% of contacts' : '&nbsp;'}</div></div>`).join('')}
  </div>

  <div class="card mt">
    <div class="card-h"><h3>By reason</h3><span class="muted small">Click a reason to filter · <a href="#" onclick="openReasons();return false">Add or edit reasons</a></span></div>
    ${reasonChips(day)}
  </div>

  <div class="page-h"><div><h2>Contacts</h2><div class="sub">${list.length} shown${S.status || S.reason || S.by || S.q ? ' · filtered' : ''}</div></div>
    <div style="display:flex;gap:8px;flex-wrap:wrap">
      <button class="btn navy" onclick="exportXlsx(false)" title="Download what is shown as an Excel file">${DL}Export Excel</button>
      <button class="btn" onclick="exportXlsx(true)" title="Download every contact as an Excel file">${DL}Export all</button>
    </div></div>
  <div class="toolbar">
    <div class="search">${SEARCH}<input class="input" id="q" placeholder="Search client, staff or notes" value="${esc(S.q)}" oninput="S.q=this.value;refreshTable()"></div>
    <select class="select" onchange="S.reason=this.value;render()"><option value="">All reasons</option>${allReasons(S.log).map(r => `<option value="${esc(r)}" ${S.reason === r ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select>
    <select class="select" onchange="S.status=this.value;render()"><option value="">All statuses</option>${STATUSES.map(s => `<option value="${s.id}" ${S.status === s.id ? 'selected' : ''}>${s.label}</option>`).join('')}</select>
    <select class="select" onchange="S.by=this.value;render()"><option value="">Everyone</option>${byStaff.map(b => `<option ${S.by === b ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select>
    ${S.status || S.reason || S.by || S.q ? `<button class="btn ghost" onclick="clearFilters()">Clear filters</button>` : ''}
  </div>
  <div class="tbl-wrap" id="tbl">${table(list)}</div>
  <div id="syncNote"></div>
  <div class="privacy mt">${LOCK}<div>${isSheet()
    ? '<b>Saved to your Google Sheet</b> (the <b>Contact Log</b> tab of the KWC Hub Sheet), so every computer connected to the Hub sees the same log. Nothing is stored on GitHub.'
    : '<b>Saved in this browser only.</b> To share the log across computers, connect the Google Sheet in <a href="../#/settings">KWC Hub → Settings</a>. Until then, use <b>Export all</b> as a backup. Nothing is stored on GitHub.'}
    <a href="#" onclick="downloadTemplate();return false">Download a blank import template</a>.</div></div>`;
  renderSync();
}
function refreshTable() { $('#tbl').innerHTML = table(filtered()); }

function table(list) {
  const showDate = S.date === 'all';
  const th = (k, l) => `<th class="${S.sort.key === k ? 'sorted' : ''}" onclick="sortBy('${k}')">${l}<span class="ar">${S.sort.key === k ? (S.sort.dir > 0 ? '↑' : '↓') : '↕'}</span></th>`;
  return `<table><thead><tr>${th('time', showDate ? 'Date' : 'Time')}${th('client', 'Client')}${th('by', 'Contacted by')}${th('reason', 'Reason')}${th('status', 'Status')}<th>Notes</th><th></th></tr></thead><tbody>
  ${list.length ? list.map(e => `<tr onclick="openEntry('${e.id}')">
    <td class="muted" style="white-space:nowrap">${showDate ? fmtNum(e.date) + ' ' : ''}${esc(e.at || '')}</td>
    <td class="nm">${esc(e.client)}</td>
    <td>${esc(e.by)}</td>
    <td><span class="reason">${esc(e.reason)}</span></td>
    <td onclick="event.stopPropagation()"><select class="st ${e.status}" onchange="quickStatus('${e.id}',this.value)" aria-label="Status">${STATUSES.map(s => `<option value="${s.id}" ${e.status === s.id ? 'selected' : ''}>${s.label}</option>`).join('')}</select></td>
    <td class="trunc muted">${esc(e.notes)}</td>
    <td class="acts"><button class="btn sm ghost" onclick="event.stopPropagation();openEntry('${e.id}')">Edit</button></td></tr>`).join('')
    : `<tr class="empty-row"><td colspan="7">No contacts${S.date === 'all' ? '' : ' on this day'}${S.status || S.reason || S.by || S.q ? ' match these filters' : ''}. <a href="#" onclick="openEntry();return false">Add one</a>.</td></tr>`}
  </tbody></table>`;
}

/* ---------- actions ---------- */
function setDate(d) { S.date = d; render(); }
function shiftDay(n) { S.date = addDays(S.date, n); render(); }
function setStatus(s) { S.status = S.status === s ? '' : s; render(); }
function setReason(r) { S.reason = S.reason === r ? '' : r; render(); }
function clearFilters() { S.status = S.reason = S.by = S.q = ''; render(); }
function sortBy(k) { S.sort = { key: k, dir: S.sort.key === k ? -S.sort.dir : (k === 'time' ? -1 : 1) }; refreshTable(); }
function quickStatus(id, v) {
  const e = S.log.find(x => x.id === id); if (!e) return;
  e.status = v; e.updated = new Date().toISOString(); upsertEntries([e]); render(); toast(`${e.client}: ${ST[v].label}`);
}

/* ---------- add / edit drawer ---------- */
function openEntry(id, draft) {
  const e = id ? S.log.find(x => x.id === id) : null;
  const d = e || { date: S.date === 'all' ? today() : S.date, at: new Date().toTimeString().slice(0, 5), client: '', by: S.staff.length === 1 ? S.staff[0] : (localStorage.getItem('kwc_contactlog_lastby') || ''), reason: '', status: 'awaiting', notes: '' };
  const d2 = draft ? Object.assign({}, d, draft) : d;
  $('#drawerIn').innerHTML = `
  <div class="d-head"><button class="close" onclick="closeEntry()" aria-label="Close">×</button>
    <div class="eyebrow">${e ? 'Edit contact' : 'New contact'}</div><h2>${e ? esc(e.client) : 'Log a contact'}</h2></div>
  <form class="d-body form" id="ef" data-id="${e ? e.id : ''}" onsubmit="saveEntry(event,'${e ? e.id : ''}')">
    <label class="f">Client name<input class="input" name="client" required value="${esc(d2.client)}" placeholder="e.g. Jane Smith" autocomplete="off"></label>
    <label class="f">Contacted by<input class="input" name="by" required value="${esc(d2.by)}" list="staffList" placeholder="Your name" autocomplete="off">
      <datalist id="staffList">${S.staff.map(s => `<option value="${esc(s)}">`).join('')}</datalist></label>
    <div class="row2">
      <label class="f">Date<input class="input" type="date" name="date" required value="${d2.date}"></label>
      <label class="f">Time (optional)<input class="input" type="time" name="at" value="${esc(d2.at || '')}"></label>
    </div>
    <div class="f"><span class="lbl">Reason for contact <a href="#" style="text-transform:none;letter-spacing:0;font-weight:500;margin-left:6px" onclick="openReasons();return false">Add or edit</a></span><div class="opts">${[...new Set([...reasons(), d2.reason].filter(Boolean))].map(r => `<label><input type="radio" name="reason" value="${esc(r)}" required ${d2.reason === r ? 'checked' : ''}><span>${esc(r)}</span></label>`).join('')}</div></div>
    <div class="f"><span class="lbl">Status</span><div class="opts">${STATUSES.map(s => `<label><input type="radio" name="status" value="${s.id}" ${d2.status === s.id ? 'checked' : ''}><span>${s.label}</span></label>`).join('')}</div></div>
    <label class="f">Notes<textarea class="note" name="notes" placeholder="What was said, next step…">${esc(d2.notes)}</textarea></label>
    <div class="f-acts">
      ${e ? `<button type="button" class="btn danger" onclick="delEntry('${e.id}')">Delete</button>` : '<span></span>'}
      <div style="display:flex;gap:8px">${e ? '' : `<button type="submit" class="btn" name="again" value="1">Save & add another</button>`}<button type="submit" class="btn navy">Save</button></div>
    </div>
  </form>`;
  $('#drawer').classList.add('on'); $('#scrim').classList.add('on'); $('#drawer').setAttribute('aria-hidden', 'false');
  setTimeout(() => $('#ef [name=client]').focus(), 250);
}
function closeEntry() { reasonsFrom = null; $('#drawer').classList.remove('on'); $('#scrim').classList.remove('on'); $('#drawer').setAttribute('aria-hidden', 'true'); }
function saveEntry(ev, id) {
  ev.preventDefault();
  const f = new FormData(ev.target), again = ev.submitter && ev.submitter.name === 'again';
  const v = { client: f.get('client').trim(), by: f.get('by').trim(), date: f.get('date'), at: f.get('at') || '', reason: f.get('reason'), status: f.get('status') || 'awaiting', notes: f.get('notes').trim(), updated: new Date().toISOString() };
  if (!v.client || !v.by || !v.date || !v.reason) { toast('Fill in client, contacted by, date and reason.'); return; }
  let e;
  if (id) e = Object.assign(S.log.find(x => x.id === id), v);
  else S.log.push(e = { id: uid(), created: v.updated, ...v });
  rememberStaff(v.by); localStorage.setItem('kwc_contactlog_lastby', v.by);
  upsertEntries([e]);
  if (S.date !== 'all' && v.date !== S.date) toast(`Saved for ${fmtLong(v.date)}`); else toast('Contact saved');
  render();
  if (again) openEntry(); else closeEntry();
}
function delEntry(id) {
  const e = S.log.find(x => x.id === id);
  if (!e || !confirm(`Delete the contact with ${e.client}?`)) return;
  S.log = S.log.filter(x => x.id !== id); removeEntry(id); closeEntry(); render(); toast('Contact deleted');
}

/* ---------- reasons: add, rename, reorder, delete ---------- */
function reasonChips(day) {
  const rows = allReasons(day).map(r => ({ r, n: day.filter(e => e.reason === r).length })).sort((a, b) => b.n - a.n);
  const used = rows.filter(x => x.n || x.r === S.reason), zero = rows.length - used.length;
  const mx = Math.max(1, ...rows.map(x => x.n));
  const show = S.allReasons ? rows : used;
  return `<div class="rchips">${show.map(({ r, n }) => `<a class="rchip ${S.reason === r ? 'on' : ''} ${n ? '' : 'zero'}" data-r="${esc(r)}" onclick="setReason(this.dataset.r)" title="${esc(r)}: ${n}">
      <span class="rn">${esc(r)}</span><b>${n}</b><i style="width:${n / mx * 100}%"></i></a>`).join('')}
    ${!used.length && !S.allReasons ? '<span class="muted small">No contacts on this day yet.</span>' : ''}
    ${zero ? `<button class="rmore" onclick="S.allReasons=!S.allReasons;render()">${S.allReasons ? 'Hide reasons with 0' : `+ ${zero} with 0`}</button>` : ''}</div>`;
}
const allReasons = list => [...new Set([...reasons(), ...list.map(e => e.reason).filter(Boolean)])];
let reasonsFrom = null;    // contact being edited when "Add or edit" was clicked from the form
function openReasons() {
  const f = $('#ef'); if (f) reasonsFrom = { id: f.getAttribute('data-id') || '', draft: Object.fromEntries(new FormData(f)) };
  const list = S.reasonList.slice().sort((a, b) => a.order - b.order);
  $('#drawerIn').innerHTML = `
  <div class="d-head"><button class="close" onclick="${reasonsFrom ? 'backToEntry()' : 'closeEntry()'}" aria-label="Close">×</button>
    <div class="eyebrow">Contact log</div><h2>Reasons for contact</h2>
    <div class="small" style="color:#C9D1E0">Renaming a reason also updates every contact that uses it.</div></div>
  <div class="d-body">
    <div class="rlist">${list.map((r, i) => {
      const n = S.log.filter(e => e.reason === r.name).length;
      return `<div class="rrow">
        <div class="rmove"><button class="btn sm ghost" title="Move up" ${i ? '' : 'disabled'} onclick="moveReason('${r.id}',-1)">↑</button><button class="btn sm ghost" title="Move down" ${i < list.length - 1 ? '' : 'disabled'} onclick="moveReason('${r.id}',1)">↓</button></div>
        <input class="input" value="${esc(r.name)}" aria-label="Reason name" onkeydown="if(event.key==='Enter')this.blur()" onchange="renameReason('${r.id}',this.value,this)">
        <span class="muted small" title="Contacts using this reason">${n}</span>
        <button class="btn sm danger" onclick="deleteReason('${r.id}')">Delete</button></div>`;
    }).join('') || '<p class="muted">No reasons yet. Add one below.</p>'}</div>
    <form class="radd" onsubmit="addReason(event)">
      <input class="input" name="name" placeholder="New reason, e.g. Birthday message" required autocomplete="off">
      <button class="btn navy" type="submit">Add reason</button>
    </form>
    ${reasonsFrom ? `<div class="f-acts"><span></span><button class="btn" onclick="backToEntry()">← Back to the contact</button></div>` : ''}
  </div>`;
  $('#drawer').classList.add('on'); $('#scrim').classList.add('on'); $('#drawer').setAttribute('aria-hidden', 'false');
}
function backToEntry() {
  const b = reasonsFrom; reasonsFrom = null;
  if (!b) return closeEntry();
  openEntry(b.id || undefined, b.draft);
}
function addReason(ev) {
  ev.preventDefault();
  const name = ev.target.name.value.trim(); if (!name) return;
  if (reasons().some(r => r.toLowerCase() === name.toLowerCase())) { toast('That reason is already on the list.'); return; }
  const r = { id: uid(), name, order: Math.max(0, ...S.reasonList.map(x => x.order)) + 1 };
  S.reasonList.push(r); saveReasons([r]);
  if (reasonsFrom) reasonsFrom.draft.reason = name;
  openReasons(); render(); toast(`Added "${name}"`);
  setTimeout(() => { const i = $('.radd input'); if (i) i.focus(); }, 50);
}
function renameReason(id, name, input) {
  const r = S.reasonList.find(x => x.id === id); name = name.trim();
  if (!r || name === r.name) return;
  if (!name) { input.value = r.name; toast('A reason needs a name. Use Delete to remove it.'); return; }
  if (S.reasonList.some(x => x.id !== id && x.name.toLowerCase() === name.toLowerCase())) { input.value = r.name; toast('That reason is already on the list.'); return; }
  const old = r.name, now = new Date().toISOString();
  r.name = name; saveReasons([r]);
  const hit = S.log.filter(e => e.reason === old); hit.forEach(e => { e.reason = name; e.updated = now; });
  if (hit.length) upsertEntries(hit);
  if (S.reason === old) S.reason = name;
  if (reasonsFrom && reasonsFrom.draft.reason === old) reasonsFrom.draft.reason = name;
  openReasons(); render();
  toast(`Renamed to "${name}"${hit.length ? ` and updated ${hit.length} contact${hit.length === 1 ? '' : 's'}` : ''}`);
}
function moveReason(id, dir) {
  const list = S.reasonList.slice().sort((a, b) => a.order - b.order), i = list.findIndex(x => x.id === id), j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  list.forEach((r, k) => { r.order = k + 1; });
  saveReasons(list); openReasons(); render();
}
function deleteReason(id) {
  const r = S.reasonList.find(x => x.id === id); if (!r) return;
  const n = S.log.filter(e => e.reason === r.name).length;
  if (!confirm(`Delete the reason "${r.name}"?` + (n ? `\n\n${n} contact${n === 1 ? '' : 's'} already use it. They keep "${r.name}" as their reason; it just won't be offered for new contacts.` : ''))) return;
  S.reasonList = S.reasonList.filter(x => x.id !== id); saveReasons();
  Sync.save({ op: 'remove', table: 'contactreasons', id });
  openReasons(); render(); toast(`Deleted "${r.name}"`);
}

/* ---------- Excel ---------- */
const HEAD = ['Date', 'Time', 'Client Name', 'Contacted By', 'Reason', 'Status', 'Notes'];
function rowOf(e) { return [fmtNum(e.date), e.at || '', e.client, e.by, e.reason, ST[e.status].label, e.notes || '']; }
function writeBook(rows, name) {
  if (!window.XLSX) { toast('Excel tools are still loading. Try again in a moment.'); return; }
  const ws = XLSX.utils.aoa_to_sheet([HEAD, ...rows]);
  ws['!cols'] = [{ wch: 12 }, { wch: 8 }, { wch: 24 }, { wch: 16 }, { wch: 24 }, { wch: 18 }, { wch: 50 }];
  ws['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: rows.length, c: HEAD.length - 1 } }) };
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Contact Log');
  XLSX.writeFile(wb, name.replace(/[\\/:*?"<>|]/g, '') + '.xlsx');
}
function exportXlsx(all) {
  const list = all ? S.log.slice().sort((a, b) => (a.date + a.at > b.date + b.at ? 1 : -1)) : filtered();
  if (!list.length) { toast('Nothing to export.'); return; }
  const label = all || S.date === 'all' ? 'all dates ' + fmtNum(today()).replace(/\//g, '-') : fmtNum(S.date).replace(/\//g, '-');
  writeBook(list.map(rowOf), `KWC Contact Log ${label}`);
}
function downloadTemplate() { writeBook([[fmtNum(today()), '09:30', 'Example Client', 'Renzel', 'Follow-up', 'Awaiting reply', 'Delete this example row']], 'KWC Contact Log template'); }

async function importFile(file) {
  if (!window.XLSX) { toast('Excel tools are still loading. Try again in a moment.'); return; }
  try {
    const wb = XLSX.read(await file.arrayBuffer(), { cellDates: false });
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '', raw: true });
    let hi = -1, map = {};
    const COLS = [['date', /^date|contact date|when/], ['at', /^time/], ['client', /client|name|member/], ['by', /contacted by|^by$|staff|who/], ['reason', /reason|purpose|type/], ['status', /status|result|outcome/], ['notes', /note|comment/]];
    for (let i = 0; i < Math.min(rows.length, 15) && hi < 0; i++) {
      const m = {};
      rows[i].forEach((h, j) => { const t = String(h).toLowerCase().trim(); const hit = t && COLS.find(([k, re]) => !(k in m) && re.test(t)); if (hit) m[hit[0]] = j; });
      if ('client' in m && 'date' in m) { hi = i; map = m; }
    }
    if (hi < 0) { toast('Could not find "Date" and "Client Name" columns in that file.'); return; }
    const seen = new Set(S.log.map(e => [e.date, norm(e.client), e.reason, norm(e.by)].join('|')));
    let added = 0, skipped = 0; const fresh = [];
    for (const r of rows.slice(hi + 1)) {
      const g = k => k in map ? r[map[k]] : '';
      const client = String(g('client')).trim(), date = cellDate(g('date'));
      if (!client || !date) continue;
      let at = g('at'); if (typeof at === 'number') { const mins = Math.round((at % 1) * 1440); at = p2(Math.floor(mins / 60)) + ':' + p2(mins % 60); }
      const e = { id: uid(), created: new Date().toISOString(), date, at: String(at || '').trim().slice(0, 5), client, by: String(g('by')).trim(), reason: matchReason(g('reason')) || 'Follow-up', status: matchStatus(g('status')), notes: String(g('notes')).trim() };
      e.updated = e.created;
      const k = [e.date, norm(e.client), e.reason, norm(e.by)].join('|');
      if (seen.has(k)) { skipped++; continue; }
      seen.add(k); S.log.push(e); fresh.push(e); rememberStaff(e.by); added++;
    }
    const known = new Set(reasons()), newR = [...new Set(fresh.map(e => e.reason).filter(r => r && !known.has(r)))];
    if (newR.length) { const o = Math.max(0, ...S.reasonList.map(r => r.order)); const add = newR.map((name, i) => ({ id: uid(), name, order: o + i + 1 })); S.reasonList.push(...add); saveReasons(add); }
    if (fresh.length) upsertEntries(fresh); render();
    toast(`Imported ${added} contact${added === 1 ? '' : 's'}${skipped ? `, skipped ${skipped} already here` : ''}.`);
  } catch (err) { console.error(err); toast('Could not read that file. Is it an Excel or CSV file?'); }
}

/* ---------- icons ---------- */
const DL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/></svg>';
const SEARCH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>';
const LOCK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';

/* ---------- events ---------- */
$('#addBtn').addEventListener('click', () => openEntry());
$('#fileIn').addEventListener('change', e => { if (e.target.files[0]) importFile(e.target.files[0]); e.target.value = ''; });
$('#scrim').addEventListener('click', closeEntry);
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') closeEntry();
  if (e.key === 'n' && !e.target.closest('input,textarea,select') && !$('#drawer').classList.contains('on')) { e.preventDefault(); openEntry(); }
});
let dragN = 0;
window.addEventListener('dragenter', e => { if ([...(e.dataTransfer?.types || [])].includes('Files')) { dragN++; $('#drop').classList.add('on'); } });
window.addEventListener('dragleave', () => { if (--dragN <= 0) { dragN = 0; $('#drop').classList.remove('on'); } });
window.addEventListener('dragover', e => e.preventDefault());
window.addEventListener('drop', e => { e.preventDefault(); dragN = 0; $('#drop').classList.remove('on'); const f = e.dataTransfer.files[0]; if (f) importFile(f); });
$('#sync').addEventListener('click', retrySync);
render();
loadSheet();
setInterval(() => { if (isSheet() && !document.hidden && !$('#drawer').classList.contains('on')) loadSheet(true); }, 60000);
window.addEventListener('focus', () => { if (isSheet() && !$('#drawer').classList.contains('on')) loadSheet(true); });
