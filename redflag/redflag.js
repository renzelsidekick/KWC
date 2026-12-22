/* =====================================================
   KWC Red Flag Report dashboard
   Reads the Monday "KWC Zero Sessions Red Flag" Excel in the browser.
   Nothing is uploaded anywhere: reports are kept in this browser's
   localStorage only, so client details never reach GitHub.
   ===================================================== */
'use strict';

const RKEY = 'kwc_rf_reports_v1';   // { [weekStart]: report }
const FKEY = 'kwc_rf_followup_v1';  // { [weekStart]: { [clientKey]: {done, note, at} } }
const MAX_WEEKS = 26;

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = s => String(s || '').toLowerCase().replace(/[^a-z]/g, '');
const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
const plural = (n, w, p) => n + ' ' + (n === 1 ? w : (p || w + 's'));

function readJSON(k, d) { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } }
function writeJSON(k, v) {
  try { localStorage.setItem(k, JSON.stringify(v)); return true; }
  catch (e) { toast('This browser is out of space. Delete an old week under History.'); return false; }
}

const S = {
  reports: readJSON(RKEY, {}),
  follow: readJSON(FKEY, {}),
  week: null,
  filters: { q: '', group: '', cls: '', status: '', fu: '' },
  sort: { key: 'days', dir: -1 },
  groupBy: {},
};

/* ---------- dates (all as 'YYYY-MM-DD' strings) ---------- */
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const p2 = n => String(n).padStart(2, '0');
const ymd = (y, m, d) => y + '-' + p2(m) + '-' + p2(d);
const utc = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
const fromUtc = t => { const d = new Date(t); return ymd(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()); };
const addDays = (s, n) => fromUtc(utc(s) + n * 864e5);
const diffDays = (a, b) => Math.round((utc(b) - utc(a)) / 864e5);
const dow = s => new Date(utc(s)).getUTCDay();
function fmt(s, o = {}) {
  if (!s) return '';
  const [y, m, d] = s.split('-').map(Number);
  return (o.dow ? DOW[dow(s)] + ' ' : '') + d + ' ' + MON[m - 1] + (o.noYear ? '' : ' ' + y);
}
const fmtNum = s => { if (!s) return ''; const [y, m, d] = s.split('-'); return d + '/' + m + '/' + y; };
const weekLabel = w => fmt(w.start, { dow: true, noYear: w.start.slice(0, 4) === w.end.slice(0, 4) }) + ' – ' + fmt(w.end, { dow: true });
const monIdx = t => { const i = MON.findIndex(m => String(t || '').toLowerCase().startsWith(m.toLowerCase())); return i < 0 ? 0 : i + 1; };

function cellDate(v) {
  if (v === '' || v == null) return '';
  if (typeof v === 'number' && v > 1000 && window.XLSX) { const p = XLSX.SSF.parse_date_code(v); return p ? ymd(p.y, p.m, p.d) : ''; }
  if (v instanceof Date && !isNaN(v)) return ymd(v.getFullYear(), v.getMonth() + 1, v.getDate());
  const s = String(v).trim();
  let m;
  if ((m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})/))) return ymd(m[3].length === 2 ? 2000 + +m[3] : +m[3], +m[2], +m[1]);
  if ((m = s.match(/^(\d{4})-(\d{2})-(\d{2})/))) return ymd(+m[1], +m[2], +m[3]);
  if ((m = s.match(/^(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4})/)) && monIdx(m[2])) return ymd(+m[3], monIdx(m[2]), +m[1]);
  return '';
}
function prevWeek(from) {                           // the Monday–Sunday week before the week of `from`
  const mon = addDays(from, -((dow(from) + 6) % 7));
  return { start: addDays(mon, -7), end: addDays(mon, -1) };
}
const today = () => { const d = new Date(); return ymd(d.getFullYear(), d.getMonth() + 1, d.getDate()); };

/* ---------- reading the Excel ---------- */
const COLS = [                                       // order matters: specific names first
  ['id', /member id|client id|^id$/],
  ['name', /^name$|client name|^client$|full name/],
  ['groups', /membership group/],
  ['lastOpt', /last pricing option/],
  ['options', /pricing option|^membership/],
  ['from', /member from|start date/],
  ['to', /member to|end date/],
  ['auto', /auto/],
  ['days', /days since/],
  ['lastVisit', /last visit( date)?$/],
  ['visits', /visits/],
  ['cat', /service category|class type/],
  ['vtype', /visit type/],
  ['expiry', /expir/],
  ['phone', /phone|mobile/],
  ['email', /e-?mail/],
  ['status', /^status$/],
  ['notes', /note/],
];

function mapHeaders(row) {
  const map = {};
  row.forEach((h, i) => {
    const t = String(h || '').toLowerCase().replace(/\s+/g, ' ').trim();
    if (!t) return;
    const hit = COLS.find(([k, re]) => !(k in map) && re.test(t));
    if (hit) map[hit[0]] = i;
  });
  return map;
}

function findTable(rows) {
  for (let i = 0; i < Math.min(rows.length, 15); i++) {
    const m = mapHeaders(rows[i]);
    if ('name' in m && Object.keys(m).length >= 3) return { hi: i, map: m };
  }
  return null;
}

function weekFromText(t) {
  t = String(t || '');
  let m = t.match(/(\d{1,2})\s*([A-Za-z]{3,9})?\.?\s*(\d{4})?\s*[-–—]\s*(\d{1,2})\s*([A-Za-z]{3,9})\.?\s*(\d{4})/);
  if (m && monIdx(m[5])) {
    const m2 = monIdx(m[5]), y2 = +m[6], m1 = m[2] && monIdx(m[2]) ? monIdx(m[2]) : m2;
    const y1 = m[3] ? +m[3] : (m1 > m2 ? y2 - 1 : y2);
    const start = ymd(y1, m1, +m[1]), end = ymd(y2, m2, +m[4]);
    if (diffDays(start, end) === 6) return { start, end };
  }
  const ds = [...t.matchAll(/(\d{1,2})\/(\d{1,2})\/(\d{4})/g)].map(x => ymd(+x[3], +x[2], +x[1]));
  for (let i = 0; i < ds.length - 1; i++) if (diffDays(ds[i], ds[i + 1]) === 6 && dow(ds[i]) === 1) return { start: ds[i], end: ds[i + 1] };
  return null;
}

function readSummary(rows) {
  const out = { groups: {}, total: 0, week: null };
  const flat = rows.slice(0, 6).map(r => r.join(' ')).join(' ');
  out.week = weekFromText(flat);
  let hi = -1, ai = -1;
  rows.forEach((r, i) => {
    if (hi >= 0) return;
    const gi = r.findIndex(c => /membership group/i.test(String(c)));
    if (gi >= 0) { hi = i; ai = r.findIndex(c => /active/i.test(String(c))); out.gcol = gi; }
  });
  if (hi < 0 || ai < 0) return out;
  for (let i = hi + 1; i < rows.length; i++) {
    const name = String(rows[i][out.gcol] || '').trim();
    if (!name) break;
    const n = Number(rows[i][ai]) || 0;
    if (/^total/i.test(name)) { out.total = n; break; }
    out.groups[name] = n;
  }
  return out;
}

async function importFile(file) {
  if (isViewer()) { toast('Only the KWC team can upload reports.'); return; }
  if (!window.XLSX) { toast('The Excel reader is still loading. Try again in a moment.'); return; }
  try {
    const wb = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: false });
    let table = null, rows = null, sum = { groups: {}, total: 0, week: null };
    for (const n of wb.SheetNames) {
      const r = XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: '' });
      if (/summary/i.test(n)) sum = readSummary(r);
      if (!table || /red ?flag/i.test(n)) { const t = findTable(r); if (t && (!table || /red ?flag/i.test(n))) { table = t; rows = r; } }
    }
    if (!table) { toast('Could not find the client list in that file. Is it the red flag Excel?'); return; }
    let week = weekFromText(file.name) || sum.week, guessed = false;
    if (!week) { week = prevWeek(file.lastModified ? cellDate(new Date(file.lastModified)) : today()); guessed = true; }

    const M = table.map, g = (r, k) => (k in M ? r[M[k]] : '');
    const str = v => String(v ?? '').replace(/\s+/g, ' ').trim();
    const list = v => str(v).split(/\s*;\s*/).filter(Boolean);
    const clients = [];
    rows.slice(table.hi + 1).forEach(r => {
      const name = str(g(r, 'name'));
      if (!name || /^total/i.test(name)) return;
      const lastVisit = cellDate(g(r, 'lastVisit'));
      const auto = g(r, 'auto');
      clients.push({
        id: str(g(r, 'id')).replace(/\.0$/, ''),
        name,
        groups: list(g(r, 'groups')),
        options: list(g(r, 'options')),
        from: cellDate(g(r, 'from')),
        to: cellDate(g(r, 'to')),
        auto: auto === true || /^(y|yes|true|1)$/i.test(str(auto)),
        lastVisit,
        visits: Number(g(r, 'visits')) || 0,
        cat: str(g(r, 'cat')),
        vtype: str(g(r, 'vtype')),
        lastOpt: str(g(r, 'lastOpt')),
        expiry: cellDate(g(r, 'expiry')),
        phone: str(g(r, 'phone')).replace(/\.0$/, ''),
        email: str(g(r, 'email')),
        notes: str(g(r, 'notes')),
      });
    });
    if (!clients.length) { toast('That file has no client rows.'); return; }
    const existed = !!S.reports[week.start], oldClients = existed ? S.reports[week.start].clients : [];
    Object.values(S.reports).forEach(r => delete r._e);
    S.reports[week.start] = { week, file: file.name, importedAt: new Date().toISOString(), clients, groups: sum.groups, total: sum.total };
    const keys = Object.keys(S.reports).sort();
    while (keys.length > MAX_WEEKS) delete S.reports[keys.shift()];
    if (!writeJSON(RKEY, S.reports)) return;
    syncWeek(S.reports[week.start], oldClients);
    S.week = week.start;
    toast((existed ? 'Replaced ' : 'Loaded ') + plural(clients.length, 'client') + ' for ' + weekLabel(week) + (guessed ? ' (week guessed from the date, check it)' : ''));
    location.hash = '#/overview';
    applyRole();
render();
renderSync();
pullSheet();
  } catch (e) {
    console.error(e);
    toast('Could not read that file: ' + e.message);
  }
}

/* ---------- derived data ---------- */
function weeks() { return Object.keys(S.reports).sort().reverse(); }
function current() {
  if (!S.week || !S.reports[S.week]) S.week = weeks()[0] || null;
  return S.week ? S.reports[S.week] : null;
}
const ckey = c => c.id || norm(c.name);
/* Mindbody exports names as "Last, First": show them as "First Last" */
const dn = c => { const n = String(c.name || '').trim(), m = n.match(/^([^,]+),\s*(.+)$/); return m ? m[2].trim() + ' ' + m[1].trim() : n; };
function enrich(rep) {
  if (rep._e) return rep;
  const end = rep.week.end;
  const prev = k => S.reports[addDays(rep.week.start, -7 * k)];
  rep.clients.forEach(c => {
    c.key = ckey(c);
    c.status = !c.lastVisit ? 'none' : c.lastVisit > end ? 'back' : 'away';
    c.days = c.lastVisit ? diffDays(c.lastVisit, end) : null;
    let streak = 1;
    for (let k = 1; k < 52; k++) { const p = prev(k); if (!p || !p.clients.some(x => ckey(x) === c.key)) break; streak++; }
    c.streak = streak;
    c.isNew = !!prev(1) && streak === 1;
  });
  Object.defineProperty(rep, '_e', { value: true, enumerable: false, configurable: true });
  return rep;
}
function fu(c) { return ((S.follow[S.week] || {})[c.key]) || {}; }
function setFu(c, patch) {
  const w = S.follow[S.week] = S.follow[S.week] || {};
  w[c.key] = Object.assign({}, w[c.key], patch, { at: new Date().toISOString() });
  writeJSON(FKEY, S.follow);
  syncFollow(S.week, c);
}

const KINDS = {
  m: { route: 'memberships', title: 'Memberships', one: 'membership', keys: c => c.groups.length ? c.groups : ['No membership group'] },
  c: { route: 'classes', title: 'Class types', one: 'class type', keys: c => [c.cat || 'No visits in 12 months'] },
};
function groupsOf(rep, kind) {
  const map = new Map();
  rep.clients.forEach(c => KINDS[kind].keys(c).forEach(k => { if (!map.has(k)) map.set(k, []); map.get(k).push(c); }));
  return [...map.entries()].map(([name, list]) => ({ name, list, active: kind === 'm' ? rep.groups[name] || 0 : 0 }))
    .sort((a, b) => b.list.length - a.list.length || a.name.localeCompare(b.name));
}
const STATUS = {
  away: { label: 'Still no visit', short: 'No visit since', icon: '<path d="M12 8v4M12 16h.01"/><circle cx="12" cy="12" r="9"/>' },
  back: { label: 'Came back this week', short: 'Came back', icon: '<path d="M5 12l5 5L20 7"/>' },
  none: { label: 'No visit in 12 months', short: 'No visit in 12 months', icon: '<path d="M6 6l12 12M18 6L6 18"/>' },
};
const counts = list => list.reduce((o, c) => (o[c.status]++, o), { away: 0, back: 0, none: 0 });
function statusPill(c) {
  const s = STATUS[c.status];
  const t = c.status === 'away' ? 'No visit since ' + fmt(c.lastVisit, { noYear: true }) : c.status === 'back' ? 'Came back ' + fmt(c.lastVisit, { noYear: true }) : s.label;
  return `<span class="st ${c.status}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round">${s.icon}</svg>${esc(t)}</span>`;
}
const repeatTag = c => c.streak > 1 ? `<span class="repeat" data-tip="On the red flag list ${c.streak} weeks in a row">↻ ${c.streak} wks</span>` : '';
const initials = n => n.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();

/* ---------- small UI helpers ---------- */
let tt;
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 3600); }
const ICON = {
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>',
  up: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/></svg>',
  down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/></svg>',
  lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
  phone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/></svg>',
  sms: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
  mail: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/></svg>',
  copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/></svg>',
};

/* ---------- router ---------- */
function route() { return location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent); }
function render() {
  const [r = 'overview', a] = route();
  $('#tip').classList.remove('on');
  document.querySelectorAll('#tabs a').forEach(x => x.classList.toggle('on', x.dataset.r === r));
  renderWeekSel();
  const full = current();
  if (full) enrich(full);
  const rep = live(full);
  const main = $('#main');
  const locked = !conn() && !!localStorage.getItem(LINK);
  document.body.classList.toggle('locked', locked);
  if (locked) { main.innerHTML = loginView(); return; }
  if (!rep && (r !== 'history' || isViewer())) { main.innerHTML = isViewer() ? viewerWaiting() : emptyView(); return; }
  if (r === 'memberships' || r === 'classes') {
    const kind = r === 'memberships' ? 'm' : 'c';
    main.innerHTML = a ? groupDetail(rep, kind, a) : groupIndex(rep, kind);
  } else if (r === 'clients') main.innerHTML = clientsView(rep);
  else if (r === 'history') main.innerHTML = historyView();
  else if (r === 'removed') main.innerHTML = removedView(full);
  else if (r === 'followups') main.innerHTML = followupsView(rep);
  else main.innerHTML = overview(rep);
  window.scrollTo(0, 0);
  requestAnimationFrame(() => {
    document.querySelectorAll('[data-w]').forEach(el => { el.style.width = el.dataset.w; });
    document.querySelectorAll('[data-h]').forEach(el => { el.style.height = el.dataset.h; });
  });
}
function renderWeekSel() {
  const sel = $('#weekSel'), ws = weeks();
  sel.classList.toggle('hide', !ws.length);
  sel.innerHTML = ws.map(w => `<option value="${w}" ${w === S.week ? 'selected' : ''}>${esc(weekLabel(S.reports[w].week))}</option>`).join('');
}

/* ---------- views ---------- */
function viewerWaiting() {
  return `<div class="empty"><div class="card login"><h2>${Sync.state === 'ok' ? 'No report yet' : Sync.state === 'error' ? 'Can’t reach the report' : 'Loading the report…'}</h2>
    <p class="muted">${Sync.state === 'ok' ? 'The KWC team hasn’t uploaded a red flag report yet. Check back on Monday.' : Sync.state === 'error' ? esc(Sync.err) + '. <a href="javascript:pullSheet()">Try again</a>' : ''}</p></div></div>`;
}
function emptyView() {
  return `<div class="empty">
    <label class="drop-zone">
      <div class="ic">${ICON.up}</div>
      <h2>Upload this Monday's red flag report</h2>
      <div class="muted">Choose or drop the <b>KWC Zero Sessions Red Flag</b> Excel file. The dashboard builds itself from it.</div>
      <input type="file" class="hide" accept=".xlsx,.xls,.csv" onchange="importFile(this.files[0]);this.value=''">
    </label>
    ${conn() ? `<div class="privacy">${ICON.lock}<div>${Sync.state === 'error' ? `<b>Can't reach the Google Sheet:</b> ${esc(Sync.err)}. <a href="javascript:pullSheet()">Try again</a>` : Sync.state === 'ok' ? '<b>Connected to the KWC Google Sheet.</b> No reports there yet. Upload this week’s file and everyone with access will see it.' : '<b>Loading the reports from the KWC Google Sheet…</b>'}</div></div>`
    : `<div class="privacy">${ICON.lock}<div><b>Using this on another device, or was the report shared with you?</b> Connect to the KWC Google Sheet with the link and passcode you were given.${connectForm()}</div></div>
    <p class="small muted">The Excel is read inside your browser. Client details are never put on GitHub. Until you connect, they are saved in this browser only.</p>`}
  </div>`;
}

function hero(rep, title, sub) {
  return `<section class="hero"><div class="hero-in">
    <div class="eyebrow">Monday red flag report · ${esc(weekLabel(rep.week))}</div>
    <h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}</div></section>`;
}

function ring(p) {
  const r = 26, c = 2 * Math.PI * r;
  return `<svg class="ring" viewBox="0 0 64 64"><circle class="bg" cx="32" cy="32" r="${r}"/><circle class="fg" cx="32" cy="32" r="${r}" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - Math.min(p, 100) / 100)}"/></svg>`;
}

function bars(groups, kind, rep) {
  const max = Math.max(1, ...groups.map(g => g.list.length));
  return `<div class="bars">${groups.map(g => {
    const n = g.list.length, ct = counts(g.list);
    const tip = `<b>${esc(g.name)}</b><br>${plural(n, 'client')} with zero sessions` + (g.active ? `<br>${pct(n, g.active)}% of ${g.active} active` : '') + `<br>Came back: ${ct.back} · Still away: ${ct.away} · None in 12m: ${ct.none}`;
    return `<a class="bar" href="#/${KINDS[kind].route}/${encodeURIComponent(g.name)}" data-tip="${esc(tip)}">
      <span class="n">${esc(g.name)}</span>
      <span class="track"><span class="fill" style="width:0" data-w="${n / max * 100}%"></span></span>
      <span class="val"><b>${n}</b>${g.active ? ` <span class="muted">· ${pct(n, g.active)}%</span>` : ''}</span></a>`;
  }).join('')}</div>`;
}

const BUCKETS = [
  ['1–2 wks', d => d >= 7 && d < 14], ['2–4 wks', d => d >= 14 && d < 28], ['1–2 mths', d => d >= 28 && d < 60],
  ['2–3 mths', d => d >= 60 && d < 90], ['3+ mths', d => d >= 90],
];
function bucketChart(rep) {
  const away = rep.clients.filter(c => c.status === 'away');
  const none = rep.clients.filter(c => c.status === 'none').length;
  const data = BUCKETS.map(([l, f]) => [l, away.filter(c => f(c.days)).length]).concat([['None in 12 mths', none]]);
  const max = Math.max(1, ...data.map(d => d[1]));
  const shades = ['var(--s1)', 'var(--s2)', 'var(--s3)', 'var(--s4)', 'var(--s5)', 'var(--navy-dk)'];
  return `<div class="cols">${data.map(([l, n], i) =>
    `<a class="col" href="#/clients" onclick="S.filters=Object.assign(blankFilters(),{status:'${i === 5 ? 'none' : 'away'}'})" data-tip="<b>${n}</b> ${i === 5 ? 'with no visit in the last 12 months' : 'last visited ' + l + ' before Sunday'}">
      <span class="cv">${n}</span><span class="c" style="height:0;background:${shades[i]}" data-h="${n / max * 120}px"></span><span class="cl">${l}</span></a>`).join('')}</div>`;
}

function overview(rep) {
  const L = rep.clients, ct = counts(L), n = L.length;
  const total = rep.total || 0;
  const repeat = L.filter(c => c.streak > 1).length, fresh = L.filter(c => c.isNew).length;
  const done = L.filter(contacted).length;
  const mg = groupsOf(rep, 'm'), cg = groupsOf(rep, 'c');
  const priority = L.filter(c => c.status !== 'back').sort((a, b) => (b.auto - a.auto) || (b.streak - a.streak) || ((b.days ?? 999) - (a.days ?? 999))).slice(0, 8);
  const prevRep = S.reports[addDays(rep.week.start, -7)];
  const delta = prevRep ? n - liveClients(prevRep).length : null;
  return hero(rep, `<em>${n}</em> ${n === 1 ? 'member' : 'members'} didn't come in last week`,
    `${total ? `That's ${pct(n, total)}% of ${total} active members. ` : ''}${ct.back ? `${ct.back} have already come back since Sunday. ` : ''}${prevRep ? `${repeat} were also on last week's list${delta ? `, and the list is ${delta > 0 ? 'up' : 'down'} ${Math.abs(delta)} on last week` : ''}.` : ''}`) +
  `<div class="lift grid g4">
    <div class="card kpi dark">${ring(total ? pct(n, total) : 0)}<div class="lbl">Zero sessions</div><div class="v">${n}${total ? `<small>of ${total}</small>` : ''}</div><div class="d">${total ? pct(n, total) + '% of active members' : 'Active members not in the file'}</div></div>
    <a class="card kpi" href="#/clients" onclick="S.filters=Object.assign(blankFilters(),{status:'away'})" style="text-decoration:none"><div class="lbl">Still no visit</div><div class="v">${ct.away}</div><div class="d">Need a follow-up this week</div></a>
    <a class="card kpi" href="#/clients" onclick="S.filters=Object.assign(blankFilters(),{status:'back'})" style="text-decoration:none"><div class="lbl">Came back this week</div><div class="v">${ct.back}</div><div class="d">Visited after Sunday ${fmt(rep.week.end, { noYear: true })}</div></a>
    <a class="card kpi" href="#/clients" onclick="S.filters=Object.assign(blankFilters(),{status:'none'})" style="text-decoration:none"><div class="lbl">No visit in 12 months</div><div class="v">${ct.none}</div><div class="d">${prevRep ? `${fresh} new to the list · ${repeat} repeat` : 'Upload weekly to see repeats'}</div></a>
  </div>
  <div class="grid g-side mt">
    <div class="card"><div class="card-h"><div><h3>By membership</h3><div class="small muted">Members with zero sessions${total ? ' · % of that group’s active members' : ''}</div></div><a class="btn sm" href="#/memberships">Open</a></div>${bars(mg.slice(0, 10), 'm', rep)}</div>
    <div class="card"><div class="card-h"><div><h3>How long since they came</h3><div class="small muted">Last visit, counted to Sunday ${fmt(rep.week.end, { noYear: true })}</div></div></div>${bucketChart(rep)}</div>
  </div>
  <div class="grid g-side mt">
    <div class="card"><div class="card-h"><div><h3>By class type</h3><div class="small muted">Service category of each client's last visit</div></div><a class="btn sm" href="#/classes">Open</a></div>${bars(cg.slice(0, 10), 'c', rep)}</div>
    <div class="card"><div class="card-h"><div><h3>Call these first</h3><div class="small muted">Auto-renewing and longest away · ${done} of ${n} contacted · <a href="#/followups">Follow-ups</a></div></div></div>
      <div class="bars">${priority.map(c => `<a class="bar" style="grid-template-columns:1fr auto" href="javascript:void 0" onclick="openClient('${esc(c.key)}')">
        <span class="nm">${esc(dn(c))}<small>${esc(c.groups.join(', ') || '—')}${c.auto ? ' · auto-renew' : ''}</small></span>
        <span class="row2" style="flex-wrap:nowrap">${copySmsBtn(c)} ${repeatTag(c)} ${c.days != null ? `<b>${c.days}</b> <span class="muted small">days</span>` : '<span class="muted small">none in 12m</span>'}</span></a>`).join('') || '<div class="muted">Everyone has come back. Nice.</div>'}</div></div>
  </div>`;
}

function groupIndex(rep, kind) {
  const K = KINDS[kind], gs = groupsOf(rep, kind);
  return hero(rep, K.title, kind === 'm' ? 'Every membership group with members who had zero sessions. Click a group to see its clients.' : 'Grouped by the service category of each client’s last visit. Click a class type to see its clients.') +
  `<div class="lift grid g3">${gs.map(g => {
    const ct = counts(g.list), n = g.list.length;
    const subs = {};
    g.list.forEach(c => (kind === 'm' ? c.options : [c.vtype || '—']).forEach(o => subs[o] = (subs[o] || 0) + 1));
    const top = Object.entries(subs).sort((a, b) => b[1] - a[1]).slice(0, 3);
    return `<a class="card gcard" href="#/${K.route}/${encodeURIComponent(g.name)}" style="text-decoration:none">
      <div class="top-row"><h3>${esc(g.name)}</h3><div class="big">${n}</div></div>
      <div class="meta"><span>${g.active ? `${pct(n, g.active)}% of ${g.active} active` : plural(n, 'client')}</span>${g.list.filter(c => c.streak > 1).length ? `<span>${g.list.filter(c => c.streak > 1).length} repeat</span>` : ''}</div>
      ${stackBar(ct, n)}
      <div class="chips">${top.map(([o, k]) => `<span class="chip out">${esc(o)} · ${k}</span>`).join('')}</div></a>`;
  }).join('')}</div>
  <div class="legend mt"><span><i style="background:var(--warn)"></i>Still no visit</span><span><i style="background:var(--ok)"></i>Came back this week</span><span><i style="background:var(--bad)"></i>No visit in 12 months</span></div>`;
}
function stackBar(ct, n) {
  return `<div class="stack" data-tip="Still no visit: ${ct.away}<br>Came back: ${ct.back}<br>None in 12 months: ${ct.none}">${['away', 'back', 'none'].map(s => ct[s] ? `<span style="width:${ct[s] / n * 100}%;background:var(--${s === 'away' ? 'warn' : s === 'back' ? 'ok' : 'bad'})"></span>` : '').join('')}</div>`;
}

const GROUP_BY = {
  m: [['opt', 'Pricing option', c => c.options.length ? c.options : ['No pricing option']], ['status', 'Status', c => [STATUS[c.status].label]], ['cls', 'Class type', c => [c.cat || 'No visits in 12 months']]],
  c: [['vtype', 'Visit type', c => [c.vtype || 'No visit type']], ['mem', 'Membership', c => c.groups.length ? c.groups : ['No membership group']], ['status', 'Status', c => [STATUS[c.status].label]]],
};
function groupDetail(rep, kind, name) {
  const K = KINDS[kind], g = groupsOf(rep, kind).find(x => x.name === name);
  if (!g) return `<div class="empty"><h2>No clients in “${esc(name)}” this week</h2><p><a class="btn" href="#/${K.route}">Back to ${K.title.toLowerCase()}</a></p></div>`;
  const opts = GROUP_BY[kind], by = S.groupBy[kind] || opts[0][0], fn = opts.find(o => o[0] === by)[2];
  const ct = counts(g.list), n = g.list.length;
  const sections = new Map();
  g.list.forEach(c => fn(c).forEach(k => { if (!sections.has(k)) sections.set(k, []); sections.get(k).push(c); }));
  const order = [...sections.entries()].sort((a, b) => b[1].length - a[1].length);
  return hero(rep, esc(name), `${plural(n, 'client')} with zero sessions${g.active ? ` · ${pct(n, g.active)}% of ${g.active} active members` : ''} · ${ct.away} still away · ${ct.back} came back · ${ct.none} none in 12 months`) +
  `<div class="lift card"><div class="toolbar" style="margin:0">
      <a class="btn sm ghost" href="#/${K.route}">← All ${K.title.toLowerCase()}</a>
      <div style="flex:1"></div><span class="lbl">Group clients by</span>
      ${opts.map(o => `<button class="btn sm ${o[0] === by ? 'navy' : ''}" onclick="S.groupBy.${kind}='${o[0]}';render()">${o[1]}</button>`).join('')}
      <button class="btn sm" onclick="exportCSV(${esc(JSON.stringify(JSON.stringify(g.list.map(c => c.key))))}, ${esc(JSON.stringify(name))})">${ICON.down} Excel</button>
    </div></div>
  ${order.map(([k, list]) => `<div class="section"><div class="section-h"><h3>${esc(k)}</h3><span class="count">${list.length}</span></div>${table(list, { compact: true })}</div>`).join('')}`;
}

/* ---------- client table ---------- */
const COLDEF = [
  ['name', 'Client', c => dn(c)],
  ['group', 'Membership', c => c.groups.join(', ')],
  ['last', 'Last visit', c => c.lastVisit || '', 'wide'],
  ['days', 'Days', c => c.days ?? 9999],
  ['visits', 'Visits', c => c.visits],
  ['cls', 'Class type', c => c.cat],
  ['status', 'Status', c => c.status],
  ['phone', 'Phone', c => c.phone],
  ['email', 'Email', c => c.email, 'wide'],
  ['fu', 'Contacted', c => contacted(c) ? 1 : 0],
]
function sortList(list) {
  const col = COLDEF.find(c => c[0] === S.sort.key) || COLDEF[4], d = S.sort.dir;
  return list.slice().sort((a, b) => { const x = col[2](a), y = col[2](b); return (typeof x === 'number' ? x - y : String(x).localeCompare(String(y))) * d || dn(a).localeCompare(dn(b)); });
}
function table(list, o = {}) {
  const cols = COLDEF;
  const th = c => `<th class="${S.sort.key === c[0] ? 'sorted' : ''} ${c[3] || ''}" onclick="sortBy('${c[0]}')">${c[1]}<span class="ar">${S.sort.key === c[0] ? (S.sort.dir > 0 ? '↑' : '↓') : '↕'}</span></th>`;
  return `<div class="tbl-wrap"><table class="ctbl"><thead><tr>${cols.map(th).join('')}</tr></thead>
  <tbody>${sortList(list).map(c => `<tr onclick="openClient('${esc(c.key)}')">
    <td class="c-name"><div class="name-cell"><div class="nm">${esc(dn(c))}<small>${esc(c.id ? '#' + c.id : '')} ${repeatTag(c)}</small></div><span class="row2" style="flex-wrap:nowrap">${copySmsBtn(c)}${delBtn(c)}</span></div></td>
    <td class="trunc" data-l="Membership" title="${esc(c.groups.join(', ') + ' · ' + c.options.join(', '))}"><div class="nm" style="font-weight:500">${esc(c.groups.join(', ') || '—')}<small>${esc(c.options.join(', '))}</small></div></td>
    <td class="wide" data-l="Last visit">${c.lastVisit ? fmtNum(c.lastVisit) : '<span class="muted">—</span>'}</td>
    <td class="num" data-l="Days away">${c.status === 'away' ? c.days : '<span class="muted">—</span>'}</td>
    <td class="num" data-l="Visits (12 months)">${c.visits || '0'}</td>
    <td class="trunc" data-l="Class type">${esc(c.cat || '—')}</td>
    <td data-l="Status">${statusPill(c)}</td>
    <td style="white-space:nowrap" data-l="Phone">${c.phone ? `<a href="tel:${esc(c.phone.replace(/[^\d+]/g, ''))}" onclick="event.stopPropagation()">${esc(c.phone)}</a>` : '<span class="muted">—</span>'}</td>
    <td class="wide trunc" data-l="Email">${c.email ? `<a href="mailto:${esc(c.email)}" onclick="event.stopPropagation()">${esc(c.email)}</a>` : '<span class="muted">—</span>'}</td>
    <td onclick="event.stopPropagation()" data-l="Contacted"><div class="chs nowrap">${chChips(c, true)}</div></td>
  </tr>`).join('') || `<tr><td colspan="${cols.length}" class="muted" style="text-align:center;padding:30px">No clients match.</td></tr>`}</tbody></table></div>`;
}
function sortBy(k) { S.sort = { key: k, dir: S.sort.key === k ? -S.sort.dir : (k === 'days' || k === 'visits' ? -1 : 1) }; render(); }
function markDone(k, v) { const c = findClient(k); if (c) { setFu(c, { done: v }); toast(v ? 'Marked as followed up' : 'Follow-up cleared'); } }

const blankFilters = () => ({ q: '', group: '', cls: '', status: '', fu: '' });
function filtered(rep) {
  const f = S.filters, q = f.q.toLowerCase().trim();
  return rep.clients.filter(c =>
    (!q || [c.name, dn(c), c.id, c.email, c.phone, c.groups.join(' '), c.options.join(' ')].join(' ').toLowerCase().includes(q)) &&
    (!f.group || KINDS.m.keys(c).includes(f.group)) &&
    (!f.cls || KINDS.c.keys(c).includes(f.cls)) &&
    (!f.status || c.status === f.status) &&
    (!f.fu || (f.fu === 'done') === contacted(c)));
}
function clientsView(rep) {
  const f = S.filters, list = filtered(rep);
  const opt = (v, l, cur) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(l)}</option>`;
  return hero(rep, 'All clients', `Every member with zero sessions in the week, with all their details. Click a client to see everything and record your follow-up.`) +
  `<div class="lift card">
    <div class="toolbar">
      <div class="search">${ICON.search}<input class="input" id="q" placeholder="Search name, ID, phone, email, membership…" value="${esc(f.q)}" oninput="S.filters.q=this.value;refreshTable()"></div>
      <select class="select" onchange="S.filters.group=this.value;refreshTable()">${opt('', 'All memberships', f.group)}${groupsOf(rep, 'm').map(g => opt(g.name, g.name, f.group)).join('')}</select>
      <select class="select" onchange="S.filters.cls=this.value;refreshTable()">${opt('', 'All class types', f.cls)}${groupsOf(rep, 'c').map(g => opt(g.name, g.name, f.cls)).join('')}</select>
      <select class="select" onchange="S.filters.status=this.value;refreshTable()">${opt('', 'Any status', f.status)}${Object.entries(STATUS).map(([k, s]) => opt(k, s.label, f.status)).join('')}</select>
      <select class="select" onchange="S.filters.fu=this.value;refreshTable()">${opt('', 'Any follow-up', f.fu)}${opt('todo', 'Not contacted yet', f.fu)}${opt('done', 'Contacted', f.fu)}</select>
      <button class="btn" onclick="exportFiltered()">${ICON.down} Excel</button>
    </div>
    <div id="tbl">${table(list)}</div>
    <div class="foot"><span id="cnt">${plural(list.length, 'client')} of ${rep.clients.length}</span><span>From ${esc(rep.file)}</span></div>
  </div>`;
}
function refreshTable() {
  const rep = live(current()), list = filtered(rep);
  $('#tbl').innerHTML = table(list);
  $('#cnt').textContent = plural(list.length, 'client') + ' of ' + rep.clients.length;
}

/* ---------- client drawer ---------- */
/* clients taken off a week's list stay in the data, marked removed, and show on the Removed tab */
const removedAt = (w, c) => ((S.follow[w] || {})[ckey(c)] || {}).removed || null;
const liveClients = r => r.clients.filter(c => !removedAt(r.week.start, c));
const live = r => r && Object.assign({}, r, { clients: liveClients(r) });
function findClient(k) { const r = current(); return r && r.clients.find(c => c.key === k); }
function openClient(k) {
  const c = findClient(k); if (!c) return;
  const tel = c.phone.replace(/[^\d+]/g, ''), f = fu(c);
  const ws = weeks().slice(0, 8).reverse();
  const dd = (l, v) => `<dt>${l}</dt><dd>${v || '<span class="muted">—</span>'}</dd>`;
  $('#drawerIn').innerHTML = `<div class="d-head">
      <button class="close" onclick="closeClient()" aria-label="Close">×</button>
      <div class="avatar">${esc(initials(dn(c)))}</div>
      <h2>${esc(dn(c))}</h2>
      <div class="row" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">${statusPill(c)} ${repeatTag(c)} ${c.id ? `<span class="small" style="color:#AEB8CC">Member #${esc(c.id)}</span>` : ''}</div>
      <div class="d-acts">
        ${tel ? `<a class="btn sm" href="tel:${esc(tel)}">${ICON.phone} Call</a><a class="btn sm" href="sms:${esc(tel)}">${ICON.sms} Text</a>` : ''}
        ${c.email ? `<a class="btn sm" href="mailto:${esc(c.email)}">${ICON.mail} Email</a>` : ''}
        ${tel ? `<button class="btn sm" onclick="copyText('${esc(c.phone)}')">${ICON.copy} Copy phone</button>` : ''}
        ${removedAt(S.week, c) ? `<button class="btn sm viewer-hide" onclick="restoreClient('${esc(c.key)}');closeClient()">↩ Restore to list</button>` : `<button class="btn sm viewer-hide" onclick="removeClient('${esc(c.key)}')">${TRASH} Remove from list</button>`}
      </div></div>
    <div class="d-body">
      ${followPanel(c)}
      ${templatePanel(c)}
      <div class="d-sec"><h4>Membership</h4><dl class="dl">
        ${dd('Membership group', esc(c.groups.join(', ')))}${dd('Pricing option', esc(c.options.join(', ')))}
        ${dd('Member from', fmt(c.from))}${dd('Member to', fmt(c.to))}${dd('Auto-renewing', c.auto ? 'Yes' : 'No')}</dl></div>
      <div class="d-sec"><h4>Activity</h4><dl class="dl">
        ${dd('Last visit', c.lastVisit ? fmt(c.lastVisit, { dow: true }) : '')}${dd('Days since (to Sunday)', c.days != null ? (c.days < 0 ? 'Came back after the week' : c.days) : '')}
        ${dd('Visits, last 12 months', String(c.visits))}${dd('Last class type', esc(c.cat))}${dd('Last visit type', esc(c.vtype))}
        ${dd('Last pricing option used', esc(c.lastOpt))}${dd('Pricing option expiry', fmt(c.expiry))}</dl></div>
      <div class="d-sec"><h4>Contact</h4><dl class="dl">
        ${dd('Phone', tel ? `<a href="tel:${esc(tel)}">${esc(c.phone)}</a>` : '')}${dd('Email', c.email ? `<a href="mailto:${esc(c.email)}">${esc(c.email)}</a>` : '')}</dl></div>
      ${c.notes ? `<div class="d-sec"><h4>Notes from the Excel</h4><div>${esc(c.notes)}</div></div>` : ''}
      <div class="d-sec"><h4>On the red flag list</h4>
        <div class="timeline">${ws.map(w => { const on = S.reports[w].clients.some(x => ckey(x) === c.key); return `<span class="${on ? 'on' : ''}" data-tip="${esc(weekLabel(S.reports[w].week))}: ${on ? 'flagged' : 'not flagged'}"></span>`; }).join('')}</div>
        <div class="timeline-l"><span>${ws.length ? fmt(ws[0], { noYear: true }) : ''}</span><span>${ws.length > 1 ? fmt(ws[ws.length - 1], { noYear: true }) : ''}</span></div>
        <div class="small muted" style="margin-top:8px">${c.streak > 1 ? `Flagged ${c.streak} weeks in a row.` : c.isNew ? 'New to the list this week.' : 'Upload each Monday to build up the history.'}</div>
      </div>
    </div>`;
  $('#drawer').dataset.key = k;
  $('#drawer').classList.add('on'); $('#scrim').classList.add('on');
  $('#drawer').setAttribute('aria-hidden', 'false');
}
function closeClient() { $('#drawer').classList.remove('on'); $('#scrim').classList.remove('on'); $('#drawer').setAttribute('aria-hidden', 'true'); }
let nt;
function saveNote(k, v) { clearTimeout(nt); nt = setTimeout(() => { const c = findClient(k); if (c) setFu(c, { note: v }); }, 400); }
function copyText(t) { copyToClipboard(t).then(() => toast('Copied ' + t), () => showCopyBox(t)); }

/* ---------- export ---------- */
function exportRows(list, label) {
  const rep = current();
  const head = ['Member ID', 'Name', 'Membership Group(s)', 'Pricing Option(s)', 'Member From', 'Member To', 'Auto Renewing', 'Last Visit', 'Days Since Last Visit', 'Visits (12 months)', 'Last Class Type', 'Last Visit Type', 'Last Pricing Option Used', 'Pricing Option Expiry', 'Phone', 'Email', 'Status', 'Weeks Flagged In A Row', 'SMS Sent', 'Email Sent', 'Called', 'Outcome', 'Follow-up Notes'];
  const rows = sortList(list).map(c => [c.id, dn(c), c.groups.join('; '), c.options.join('; '), fmtNum(c.from), fmtNum(c.to), c.auto ? 'Yes' : 'No', fmtNum(c.lastVisit), c.days ?? '', c.visits, c.cat, c.vtype, c.lastOpt, fmtNum(c.expiry), c.phone, c.email, STATUS[c.status].label, c.streak, ...['sms', 'email', 'call'].map(ch => fu(c)[ch] ? new Date(fu(c)[ch]).toLocaleDateString('en-AU') : ''), fu(c).outcome || '', fu(c).note || '']);
  const ws = XLSX.utils.aoa_to_sheet([head, ...rows]);
  ws['!cols'] = head.map(h => ({ wch: Math.max(12, h.length + 2) }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Clients');
  XLSX.writeFile(wb, `KWC Red Flag ${label} ${fmt(rep.week.start, { noYear: true })} - ${fmt(rep.week.end)}.xlsx`.replace(/[\\/:*?"<>|]/g, ''));
}
function exportFiltered() { exportRows(filtered(live(current())), 'clients'); }
function exportCSV(keysJson, name) { const ks = new Set(JSON.parse(keysJson)); exportRows(current().clients.filter(c => ks.has(c.key)), name); }

/* ---------- history ---------- */
function historyView() {
  const ws = weeks();
  if (!ws.length) return emptyView();
  const asc = ws.slice(0, 12).reverse(), max = Math.max(1, ...asc.map(w => liveClients(S.reports[w]).length));
  const rep = current();
  return hero(live(enrich(rep)), 'History', `Every Monday upload is kept (up to ${MAX_WEEKS} weeks), so you can compare weeks and spot members who keep showing up.`) +
  `<div class="lift grid g-side">
    <div class="card"><div class="card-h"><h3>Zero-session members by week</h3></div>
      <div class="spark">${asc.map(w => { const r = S.reports[w], n = liveClients(r).length; return `<div data-tip="<b>${n}</b> on ${esc(weekLabel(r.week))}${r.total ? `<br>${pct(n, r.total)}% of ${r.total} active` : ''}"><b>${n}</b><i style="height:0" data-h="${n / max * 110}px"></i><span>${fmt(w, { noYear: true })}</span></div>`; }).join('')}</div></div>
    ${syncCard()}
  </div>
  <div class="card mt"><div class="hist-row lbl" style="border:0"><span>Week</span><span>Zero sessions</span><span>Still no visit</span><span>Came back</span><span>None in 12m</span><span></span></div>
  ${ws.map(w => { const r = live(enrich(S.reports[w])), ct = counts(r.clients); return `<div class="hist-row">
    <span><a href="#/overview" onclick="S.week='${w}'"><b>${esc(weekLabel(r.week))}</b></a><br><span class="small muted">${esc(r.file)}</span></span>
    <span><b>${r.clients.length}</b>${r.total ? ` <span class="muted small">of ${r.total}</span>` : ''}</span><span>${ct.away}</span><span>${ct.back}</span><span>${ct.none}</span>
    <span>${isViewer() ? '' : `<button class="btn sm ghost" onclick="delWeek('${w}')">Delete</button>`}</span></div>`; }).join('')}</div>`;
}
function delWeek(w) {
  if (isViewer()) return;
  if (!confirm('Delete the report for ' + weekLabel(S.reports[w].week) + (conn() ? ' for everyone? It is removed from the Google Sheet too.' : ' from this browser?'))) return;
  syncDeleteWeek(w, S.reports[w].clients, S.follow[w]);
  delete S.reports[w]; delete S.follow[w];
  writeJSON(RKEY, S.reports); writeJSON(FKEY, S.follow);
  Object.values(S.reports).forEach(r => delete r._e);
  S.reports = readJSON(RKEY, {});
  if (S.week === w) S.week = null;
  render();
}

/* ---------- full screen ---------- */
function toggleFull() {
  const d = document;
  if (d.fullscreenElement || d.webkitFullscreenElement) (d.exitFullscreen || d.webkitExitFullscreen).call(d);
  else { const el = d.documentElement; (el.requestFullscreen || el.webkitRequestFullscreen).call(el); }
}
document.addEventListener('fullscreenchange', () => document.body.classList.toggle('is-full', !!document.fullscreenElement));

/* ---------- events ---------- */
window.addEventListener('hashchange', () => { closeClient(); render(); });
$('#fileIn').addEventListener('change', e => { if (e.target.files[0]) importFile(e.target.files[0]); e.target.value = ''; });
$('#weekSel').addEventListener('change', e => { S.week = e.target.value; render(); });
$('#scrim').addEventListener('click', closeClient);
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeClient(); });
let dragN = 0;
window.addEventListener('dragenter', e => { if ([...(e.dataTransfer?.types || [])].includes('Files')) { dragN++; $('#drop').classList.add('on'); } });
window.addEventListener('dragleave', () => { if (--dragN <= 0) { dragN = 0; $('#drop').classList.remove('on'); } });
window.addEventListener('dragover', e => e.preventDefault());
window.addEventListener('drop', e => { e.preventDefault(); dragN = 0; $('#drop').classList.remove('on'); const f = e.dataTransfer.files[0]; if (f) importFile(f); });
const tip = $('#tip');
document.addEventListener('mousemove', e => {
  const el = e.target.closest && e.target.closest('[data-tip]');
  if (!el) { tip.classList.remove('on'); return; }
  tip.innerHTML = el.dataset.tip; tip.classList.add('on');
  const w = tip.offsetWidth, h = tip.offsetHeight;
  tip.style.left = Math.min(e.clientX + 14, innerWidth - w - 8) + 'px';
  tip.style.top = (e.clientY + 16 + h > innerHeight ? e.clientY - h - 12 : e.clientY + 16) + 'px';
});
render();
renderSync();
pullSheet();
