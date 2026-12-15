/* ================= NO-SHOWS & CANCELS · weekly Attendance Analysis =================
   Import Mindbody's "Attendance Analysis" Excel (Client · ID · Paid Visits ·
   Signed-In Visits · No-Shows · Cancelled · Total Visits) for a date range, then
   see who no-showed or cancelled. Saved in the "visits" table (Sheet tab
   "Visit Report" when connected). Loaded after attendance.js, before imports.js. */

const VIS_COLS = {
  client: /^(client|client name|name|full name|customer|member)$|client/i,
  first: /^first/i, last: /^last|surname/i,
  clientId: /^(id|client id|clientid|mindbody id|member id|client #|client number)$/i,
  paid: /paid/i, signedIn: /sign/i, noShows: /no.?show/i, cancelled: /cancel/i, total: /total/i,
};
const VIS_FILTERS = ['Need follow-up', 'No-shows', 'Cancelled', 'Not contacted', 'All clients'];

function visState() {
  const st = attState();
  st.vis = st.vis || { week: '', filter: 'Need follow-up', q: '', sel: new Set() };
  return st.vis;
}
const visWeekKey = r => r.weekStart + '|' + r.weekEnd;
const visWeekLabel = k => { const [a, b] = k.split('|'); return a === b ? shortDate(a) : `${shortDate(a)} – ${shortDate(b)}${b ? ' ' + b.slice(0, 4) : ''}`; };
function visWeeks() { return [...new Set(DB.visits.map(visWeekKey))].sort().reverse(); }
const flipName = s => { s = String(s || '').trim(); return s.includes(',') ? s.split(',').map(x => x.trim()).filter(Boolean).reverse().join(' ') : s; };
const visKeyOf = r => r.clientId ? 'id:' + r.clientId : 'n:' + normName(r.client);
const issues = r => num(r.noShows) + num(r.cancelled);

/* rows for the chosen week, or every week added up per client */
function visRows(week) {
  if (week !== 'all') return DB.visits.filter(r => visWeekKey(r) === week).map(r => Object.assign({}, r, { ids: [r.id], weeks: 1 }));
  const by = new Map();
  DB.visits.forEach(r => {
    const k = visKeyOf(r), a = by.get(k);
    if (!a) { by.set(k, Object.assign({}, r, { ids: [r.id], weeks: 1, paid: num(r.paid), signedIn: num(r.signedIn), noShows: num(r.noShows), cancelled: num(r.cancelled), total: num(r.total), contacted: bool(r.contacted) })); return; }
    a.ids.push(r.id); a.weeks++;
    ['paid', 'signedIn', 'noShows', 'cancelled', 'total'].forEach(f => a[f] += num(r[f]));
    a.contacted = a.contacted && bool(r.contacted);
    if (r.notes) a.notes = [a.notes, r.notes].filter(Boolean).join(' · ');
  });
  return [...by.values()];
}
/* Dates: the Attendance Analysis Excel only has totals, so dates come from what else
   the Hub knows about that client in the report's date range: the Fees page imports
   (Cancellations Excel + No Show / Late Cancel fee list) and the daily sign-in check. */
const nameKey = s => normName(flipName(s)).split(' ').filter(Boolean).sort().join(' ');
const fmtDay = d => d ? parseYmd(d).toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' }) : '';
function visEvents(r, week) {
  const [from, to] = week === 'all' ? ['0000', '9999'] : week.split('|');
  const k = nameKey(r.client), inRange = d => d && d >= from && d <= to, seen = new Map();
  const add = (kind, date, time, cx, cls) => {
    const key = date + '|' + (time || '') + '|' + (kind === 'No-show' ? 'n' : 'c');
    const e = seen.get(key);
    if (e) { if (kind === 'Late cancel' && e.kind === 'Cancelled') e.kind = kind; if (!e.cx && cx) e.cx = cx; if (!e.cls && cls) e.cls = cls; return; }
    seen.set(key, { kind, date, time: time || '', cx: cx || '', cls: cls || '' });
  };
  DB.fees.forEach(f => {
    if (!inRange(f.classDate) || nameKey(f.client) !== k) return;
    let kind = /no.?show/i.test(f.type) ? 'No-show' : /late/i.test(f.type) ? 'Late cancel' : 'Cancelled';
    if (kind === 'Cancelled' && f.cancelledAt && f.classTime) {
      const mins = (new Date(f.classDate + 'T' + f.classTime) - new Date(String(f.cancelledAt).replace(' ', 'T'))) / 60000;
      if (isFinite(mins) && mins < 120) kind = 'Late cancel';
    }
    add(kind, f.classDate, f.classTime, f.cancelledAt, f.className);
  });
  DB.attendance.forEach(a => {
    if (!inRange(a.date) || nameKey(a.client) !== k || !/no-show|late cancel/i.test(a.status)) return;
    add(a.status, a.date, a.classTime, a.cancelledAt, a.className);
  });
  (r.ids || [r.id]).forEach(id => { const v = DB.visits.find(x => x.id === id); visManual(v).forEach(e => add(e.kind, e.date, e.time, e.cx, e.cls)); });
  return [...seen.values()].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
}
const visEventText = e => `${e.kind} ${fmtDay(e.date)}${e.time ? ' ' + ampm(e.time) : ''}${e.cls ? ' ' + e.cls : ''}${e.cx && e.kind !== 'No-show' ? ` (cancelled ${fmtDay(String(e.cx).slice(0, 10))} ${ampm(String(e.cx).slice(11, 16))})` : ''}`;
function visManual(v) { if (!v || !v.dates) return []; try { const a = typeof v.dates === 'string' ? JSON.parse(v.dates) : v.dates; return Array.isArray(a) ? a : []; } catch (e) { return []; } }
function visDatesCell(r, week) {
  const ev = visEvents(r, week), one = week !== 'all';
  const addBtn = one ? `<button class="btn sm" style="margin-top:4px;padding:2px 8px" onclick="openVisDate('${jsq(r.id)}')">${I.plus} ${ev.length ? 'Add / edit' : 'Add date'}</button>` : '';
  if (!issues(r) && !ev.length) return addBtn ? `<span class="muted small">–</span>` : '';
  if (!ev.length) return `<div class="small" style="color:var(--bad)">Date not known yet</div>${addBtn}`;
  return ev.map(e => `<div class="small" style="margin:2px 0;white-space:nowrap"><span class="pill ${e.kind === 'No-show' ? 'bad' : 'warn'}" style="padding:1px 7px">${esc(e.kind)}</span> <b>${esc(fmtDay(e.date))}</b>${e.time ? ' ' + esc(ampm(e.time)) : ''}${e.cx && e.kind !== 'No-show' ? `<span class="muted"> · cancelled ${esc(fmtDay(String(e.cx).slice(0, 10)))} ${esc(ampm(String(e.cx).slice(11, 16)))}</span>` : ''}</div>`).join('') + addBtn;
}

/* ---- type in the dates yourself ---- */
function vdLine(e, i, min, max) {
  return `<div class="row" style="gap:8px;margin-top:8px;flex-wrap:nowrap" id="vdL${i}">
    <select class="input" id="vdK${i}" style="width:130px">${['No-show', 'Late cancel', 'Cancelled'].map(x => `<option ${e.kind === x ? 'selected' : ''}>${x}</option>`).join('')}</select>
    <input class="input" type="date" id="vdD${i}" style="width:160px" value="${esc(e.date || '')}" min="${esc(min || '')}" max="${esc(max || '')}" title="Class date">
    <input class="input" type="time" id="vdT${i}" style="width:120px" value="${esc(e.time || '')}" title="Class time">
    <input class="input" type="datetime-local" id="vdC${i}" value="${esc(String(e.cx || '').replace(' ', 'T'))}" title="When they cancelled (cancels only)">
    <button class="icon" title="Remove" onclick="this.parentNode.remove()">${I.x}</button></div>`;
}
function vdAddLine(id) { const v = DB.visits.find(x => x.id === id) || {}; $('vdList').insertAdjacentHTML('beforeend', vdLine({ kind: 'No-show' }, window._vdN++, v.weekStart, v.weekEnd)); }
function openVisDate(id) {
  const v = DB.visits.find(x => x.id === id); if (!v) return;
  const list = visManual(v), need = num(v.noShows) + num(v.cancelled);
  const rows = list.length ? list : Array.from({ length: Math.max(1, need) }, (_, i) => ({ kind: i < num(v.noShows) ? 'No-show' : 'Cancelled', date: '' }));
  window._vdN = rows.length;
  openModal(`${modalHead('Dates · ' + v.client)}
    <p class="small muted" style="margin-top:0">${num(v.noShows)} no-show${num(v.noShows) === 1 ? '' : 's'} and ${num(v.cancelled)} cancelled in ${esc(visWeekLabel(visWeekKey(v)))}. Add the class date for each one and, for cancels, when they cancelled. Dates from the Cancellations Excel fill in by themselves.</p>
    <div class="row small muted" style="gap:8px;flex-wrap:nowrap;margin-top:6px"><span style="width:130px">Type</span><span style="width:160px">Class date</span><span style="width:120px">Class time</span><span>Cancelled at</span></div>
    <div id="vdList">${rows.map((e, i) => vdLine(e, i, v.weekStart, v.weekEnd)).join('')}</div>
    <button class="btn sm" style="margin-top:10px" onclick="vdAddLine('${jsq(id)}')">${I.plus} Add another</button>
    ${modalFoot(`saveVisDate('${jsq(id)}')`)}`, 860);
}
async function saveVisDate(id) {
  const v = DB.visits.find(x => x.id === id); if (!v) return;
  const out = [];
  for (let i = 0; i < (window._vdN || 0); i++) {
    if (!$('vdL' + i)) continue;
    const date = $('vdD' + i).value; if (!date) continue;
    out.push({ kind: $('vdK' + i).value, date, time: $('vdT' + i).value, cx: $('vdC' + i).value.replace('T', ' ') });
  }
  closeModal();
  const saved = await Store.upsert('visits', Object.assign({}, v, { dates: JSON.stringify(out) }));
  toast(out.length ? `Saved ${out.length} date${out.length === 1 ? '' : 's'}` : 'Dates cleared');
  await syncVisitFees(saved);
  renderVisits();
}

/* ---- Mindbody Cancellations Excel straight from this page (saved on the Fees list too) ---- */
async function visImportCancels(input) {
  const rf = renderFees; renderFees = () => {};
  try { await importCancellations(input); } finally { renderFees = rf; }
  renderVisits();
}

/* how many OTHER imported weeks this client also no-showed or cancelled */
function visRepeat(r, week) {
  const k = visKeyOf(r);
  return new Set(DB.visits.filter(x => visWeekKey(x) !== week && visKeyOf(x) === k && issues(x) > 0).map(visWeekKey)).size;
}

function renderVisits() {
  const vs = visState(), weeks = visWeeks();
  if (vs.week !== 'all' && !weeks.includes(vs.week)) vs.week = weeks[0] || '';
  const all = vs.week ? visRows(vs.week) : [];
  const sum = f => all.reduce((s, r) => s + num(r[f]), 0);
  const nsList = all.filter(r => num(r.noShows) > 0), cxList = all.filter(r => num(r.cancelled) > 0), flagged = all.filter(r => issues(r) > 0);
  const q = vs.q.trim().toLowerCase();
  let shown = vs.filter === 'No-shows' ? nsList : vs.filter === 'Cancelled' ? cxList : vs.filter === 'Need follow-up' ? flagged
    : vs.filter === 'Not contacted' ? flagged.filter(r => !bool(r.contacted)) : all;
  if (q) shown = shown.filter(r => String(r.client).toLowerCase().includes(q) || String(r.clientId).includes(q));
  shown = shown.slice().sort((a, b) => vs.filter === 'All clients' && !q
    ? String(a.client).localeCompare(b.client)
    : (num(b.noShows) - num(a.noShows)) || (num(b.cancelled) - num(a.cancelled)) || String(a.client).localeCompare(b.client));
  // keep only selections that are still visible
  const shownIds = new Set(shown.map(r => r.id));
  [...vs.sel].forEach(id => { if (!shownIds.has(id)) vs.sel.delete(id); });
  vs.shown = shown;
  const allSel = shown.length > 0 && shown.every(r => vs.sel.has(r.id)), someSel = vs.sel.size > 0;
  const pct = (a, b) => b ? Math.round(a / b * 100) + '%' : '0%';

  $('main').innerHTML = `<div class="inner" style="max-width:1180px">
    ${modeBanner()}
    ${attTabs()}
    <div class="hero maroon">
      <div class="eyebrow">${esc(cfg.studio)} · Attendance Analysis</div>
      <h1>No-shows <em>&amp; cancellations</em></h1>
      <div class="sub">${vs.week ? (vs.week === 'all' ? `All ${weeks.length} imported report${weeks.length === 1 ? '' : 's'}` : esc(visWeekLabel(vs.week))) : 'Upload the Attendance Analysis Excel from Mindbody to start'}</div>
      ${vs.week ? `<div class="stats">
        <div><b>${all.length}</b><span>Clients</span></div>
        <div><b>${sum('total')}</b><span>Total visits</span></div>
        <div><b>${sum('signedIn')}</b><span>Signed in</span></div>
        <div><b>${sum('paid')}</b><span>Paid visits</span></div>
        <div><b>${sum('noShows')}</b><span>No-shows · ${nsList.length} client${nsList.length === 1 ? '' : 's'}</span></div>
        <div><b>${sum('cancelled')}</b><span>Cancelled · ${cxList.length} client${cxList.length === 1 ? '' : 's'}</span></div>
      </div>` : ''}
      <div class="row" style="margin-top:16px">
        ${weeks.length ? `<select class="input" style="width:auto;background:rgba(255,255,255,.95);color:var(--ink)" onchange="visState().week=this.value;visState().sel.clear();renderVisits()">
          ${weeks.map(k => `<option value="${esc(k)}" ${vs.week === k ? 'selected' : ''}>${esc(visWeekLabel(k))}</option>`).join('')}
          ${weeks.length > 1 ? `<option value="all" ${vs.week === 'all' ? 'selected' : ''}>All reports added up</option>` : ''}</select>` : ''}
        <span style="flex:1"></span>
        ${weeks.length ? `<label class="btn" title="Mindbody → Reports → Cancellations → Excel. Fills in the cancel dates.">${I.up} Cancellations Excel (dates)<input type="file" class="hide" accept=".xlsx,.xls" onchange="visImportCancels(this)"></label>` : ''}
        <label class="btn tan" title="Mindbody → Reports → Attendance Analysis → Excel">${I.up} Upload Excel<input type="file" class="hide" accept=".xlsx,.xls,.csv" onchange="visImportFile(this)"></label>
      </div>
    </div>

    ${vs.week ? `<div class="grid g3 mb">
      <div class="card" style="border-left:4px solid var(--bad);cursor:pointer" onclick="visState().filter='No-shows';renderVisits()">
        <div class="lbl">No-shows</div><div style="font:700 30px var(--head);margin:6px 0 2px;color:var(--bad)">${nsList.length}</div>
        <div class="small muted">client${nsList.length === 1 ? '' : 's'} · ${sum('noShows')} missed class${sum('noShows') === 1 ? '' : 'es'} · ${pct(sum('noShows'), sum('total'))} of bookings</div></div>
      <div class="card" style="border-left:4px solid var(--warn);cursor:pointer" onclick="visState().filter='Cancelled';renderVisits()">
        <div class="lbl">Cancelled</div><div style="font:700 30px var(--head);margin:6px 0 2px;color:var(--warn)">${cxList.length}</div>
        <div class="small muted">client${cxList.length === 1 ? '' : 's'} · ${sum('cancelled')} cancelled booking${sum('cancelled') === 1 ? '' : 's'} · ${pct(sum('cancelled'), sum('total'))} of bookings</div></div>
      <div class="card" style="border-left:4px solid var(--navy)">
        <div class="lbl">Follow up</div><div style="font:700 30px var(--head);margin:6px 0 2px">${flagged.filter(r => !bool(r.contacted)).length}<span class="small muted" style="font-weight:400"> of ${flagged.length} not contacted</span></div>
        <div class="row" style="margin-top:6px"><button class="btn sm" onclick="copyVisList(this)">${I.copy} Copy list</button><button class="btn sm" onclick="exportVisXlsx()">${I.down2} Excel</button></div></div>
    </div>` : ''}

    <div class="card">
      <div class="row between"><h3>${I.list} ${vs.filter === 'All clients' ? 'All clients' : 'Clients who no-showed or cancelled'}</h3>
        <div class="chips">${VIS_FILTERS.map(f => `<button class="chip ${vs.filter === f ? 'active' : ''}" onclick="visState().filter='${f}';renderVisits()">${f}${f === 'Need follow-up' ? ' · ' + flagged.length : f === 'No-shows' ? ' · ' + nsList.length : f === 'Cancelled' ? ' · ' + cxList.length : f === 'All clients' ? ' · ' + all.length : ''}</button>`).join('')}</div></div>
      ${vs.week ? `<div class="row" style="margin:12px 0 4px;gap:10px">
        <input class="input" style="max-width:260px" placeholder="Search name or ID…" value="${esc(vs.q)}" oninput="visState().q=this.value;clearTimeout(window._visQ);window._visQ=setTimeout(()=>{renderVisits();const i=document.querySelector('#main input[placeholder^=Search]');if(i){i.focus();i.setSelectionRange(i.value.length,i.value.length)}},250)">
        <span style="flex:1"></span>
        ${someSel ? `<span class="small muted">${vs.sel.size} selected</span>
          <button class="btn sm" onclick="visMarkContacted(true)">${I.check} Mark contacted</button>
          <button class="btn sm danger" onclick="visDeleteSelected()">${I.trash} Delete selected</button>` : ''}
        ${vs.week !== 'all' ? `<button class="btn sm danger" onclick="visDeleteWeek()" title="Remove this whole report">${I.trash} Delete this report</button>` : `<button class="btn sm danger" onclick="visDeleteWeek('all')">${I.trash} Delete all reports</button>`}
      </div>` : ''}
      ${!vs.week ? `<div class="empty" style="padding:34px 10px;margin-top:14px">
          <div style="font-weight:600;color:var(--ink)">No attendance report yet.</div>
          <div class="small" style="margin:6px 0 14px">In Mindbody, run <b>Attendance Analysis</b> for the week, export it to Excel, and upload it here.<br>Columns used: Client, ID, Paid Visits, Signed-In Visits, No-Shows, Cancelled, Total Visits.</div>
          <label class="btn primary">${I.up} Upload Excel<input type="file" class="hide" accept=".xlsx,.xls,.csv" onchange="visImportFile(this)"></label></div>`
      : !shown.length ? `<div class="empty" style="margin-top:12px">${q ? 'No client matches that search.' : vs.filter === 'Not contacted' ? 'Everyone on the list has been contacted. 🎉' : 'Nobody in this group for this report.'}</div>`
      : `<div class="tablewrap" style="margin-top:8px"><table style="min-width:1040px">
        <thead><tr>
          <th style="width:34px"><input type="checkbox" title="Select all shown" ${allSel ? 'checked' : ''} onchange="visSelectAll(this.checked)"></th>
          <th>Client</th><th style="min-width:220px">No-show / cancel dates</th><th>ID</th><th style="text-align:center">No-shows</th><th style="text-align:center">Cancelled</th>
          <th style="text-align:center">Signed in</th><th style="text-align:center">Paid</th><th style="text-align:center">Total</th>
          <th>Flags</th><th style="text-align:center">Contacted</th><th>Notes</th><th></th></tr></thead>
        <tbody>${shown.map(r => visRow(r, vs)).join('')}</tbody></table></div>
        <div class="small muted" style="margin-top:8px">Showing ${shown.length} client${shown.length === 1 ? '' : 's'}. Tick the box in the header to select everyone shown.</div>`}
    </div>
  </div>`;
  const hb = document.querySelector('#main thead input[type=checkbox]'); if (hb) hb.indeterminate = someSel && !allSel;
}

function visRow(r, vs) {
  const ns = num(r.noShows), cx = num(r.cancelled), rep = vs.week === 'all' ? 0 : visRepeat(r, vs.week);
  const flags = [];
  if (rep) flags.push(`<span class="pill bad" title="Also no-showed or cancelled in ${rep} other report${rep === 1 ? '' : 's'}">Repeat · ${rep + 1} reports</span>`);
  if (vs.week === 'all' && r.weeks > 1 && issues(r) > 1) flags.push(`<span class="pill tan">${r.weeks} reports</span>`);
  if (num(r.signedIn) > num(r.paid)) flags.push('<span class="pill warn" title="More signed-in visits than paid visits">Unpaid visit</span>');
  const cell = (v, cls) => `<td style="text-align:center">${v ? `<span class="pill ${cls}">${v}</span>` : '<span class="muted">0</span>'}</td>`;
  const one = vs.week !== 'all';
  return `<tr style="${vs.sel.has(r.id) ? 'background:var(--tanSoft)' : ''}">
    <td><input type="checkbox" ${vs.sel.has(r.id) ? 'checked' : ''} onchange="visToggle('${jsq(r.id)}',this.checked)"></td>
    <td><b>${esc(r.client)}</b></td>
    <td>${visDatesCell(r, vs.week)}</td>
    <td class="small muted">${esc(r.clientId || '')}</td>
    ${cell(ns, 'bad')}${cell(cx, 'warn')}
    <td style="text-align:center">${num(r.signedIn)}</td><td style="text-align:center">${num(r.paid)}</td><td style="text-align:center"><b>${num(r.total)}</b></td>
    <td>${flags.join(' ')}</td>
    <td style="text-align:center">${one ? `<input type="checkbox" ${bool(r.contacted) ? 'checked' : ''} onchange="visSet('${jsq(r.id)}','contacted',this.checked)">` : (r.contacted ? I.check.replace('<svg', '<svg style="width:15px;color:var(--ok)"') : '')}</td>
    <td style="width:20%">${one ? `<input class="input" value="${esc(r.notes || '')}" placeholder="Note…" onchange="visSet('${jsq(r.id)}','notes',this.value)">` : `<span class="small">${esc(r.notes || '')}</span>`}</td>
    <td class="nowrap" style="text-align:right"><button class="icon" title="Delete" onclick="visDeleteIds(['${r.ids.map(jsq).join("','")}'],'${jsq(r.client)}')">${I.trash}</button></td></tr>`;
}

/* ---- selection ---- */
function visToggle(id, on) { const s = visState().sel; on ? s.add(id) : s.delete(id); renderVisits(); }
function visSelectAll(on) { const vs = visState(); vs.sel.clear(); if (on) (vs.shown || []).forEach(r => vs.sel.add(r.id)); renderVisits(); }
const visSelectedIds = () => { const vs = visState(); return (vs.shown || []).filter(r => vs.sel.has(r.id)).flatMap(r => r.ids); };

async function visSet(id, field, v) {
  const r = DB.visits.find(x => x.id === id); if (!r) return;
  await Store.upsert('visits', Object.assign({}, r, { [field]: field === 'contacted' ? (v ? 'true' : '') : v }));
  if (field === 'contacted') renderVisits();
}
async function visMarkContacted(on) {
  const ids = new Set(visSelectedIds()), rows = DB.visits.filter(r => ids.has(r.id));
  if (!rows.length) return;
  await Store.upsertMany('visits', rows.map(r => Object.assign({}, r, { contacted: on ? 'true' : '' })));
  visState().sel.clear(); toast(`${rows.length} marked as contacted`); renderVisits();
}

/* ---- delete ---- */
async function visDeleteIds(ids, label) {
  if (!ids.length) return;
  if (!(await confirmBox(ids.length === 1 ? 'Delete this client from the report?' : `Delete ${ids.length} rows?`, label || ''))) return;
  await Store.removeMany('visits', ids);
  ids.forEach(id => visState().sel.delete(id));
  toast(`Deleted ${ids.length} row${ids.length === 1 ? '' : 's'}`); renderVisits();
}
async function visDeleteSelected() {
  const vs = visState(), ids = visSelectedIds();
  const names = (vs.shown || []).filter(r => vs.sel.has(r.id)).map(r => r.client);
  if (!ids.length) return;
  if (!(await confirmBox(`Delete ${names.length} selected client${names.length === 1 ? '' : 's'}?`,
    `${names.slice(0, 8).join(', ')}${names.length > 8 ? ` and ${names.length - 8} more` : ''}\n\nThis removes them from ${vs.week === 'all' ? 'every imported report' : 'this report'}. It can't be undone, but you can upload the Excel again.`, `Delete ${names.length}`))) return;
  await Store.removeMany('visits', ids);
  vs.sel.clear(); toast(`Deleted ${names.length} client${names.length === 1 ? '' : 's'}`); renderVisits();
}
async function visDeleteWeek(which) {
  const vs = visState(), week = which === 'all' ? 'all' : vs.week;
  const rows = week === 'all' ? DB.visits.slice() : DB.visits.filter(r => visWeekKey(r) === week);
  if (!rows.length) return;
  if (!(await confirmBox(week === 'all' ? 'Delete ALL attendance reports?' : 'Delete this whole report?',
    `${week === 'all' ? `Every imported report (${visWeeks().length}) and all ${rows.length} rows` : `${visWeekLabel(week)} · ${rows.length} clients`} will be removed, including contacted ticks and notes.\n\nThis can't be undone, but you can upload the Excel again.`, week === 'all' ? 'Delete everything' : 'Delete report'))) return;
  await Store.removeMany('visits', rows.map(r => r.id));
  vs.sel.clear(); vs.week = ''; toast('Report deleted'); renderVisits();
}

/* ---- copy / export ---- */
function copyVisList(btn) {
  const vs = visState(), rows = visRows(vs.week).filter(r => issues(r) > 0).sort((a, b) => issues(b) - issues(a) || String(a.client).localeCompare(b.client));
  const line = r => `• ${r.client}${num(r.noShows) ? ` · ${num(r.noShows)} no-show${num(r.noShows) === 1 ? '' : 's'}` : ''}${num(r.cancelled) ? ` · ${num(r.cancelled)} cancelled` : ''}${bool(r.contacted) ? ' (contacted)' : ''}${visEvents(r, vs.week).map(e => '\n    – ' + visEventText(e)).join('')}`;
  const ns = rows.filter(r => num(r.noShows) > 0), cx = rows.filter(r => !num(r.noShows) && num(r.cancelled) > 0);
  const text = `No-shows & cancellations · ${vs.week === 'all' ? 'all reports' : visWeekLabel(vs.week)}\n\nNO-SHOWS (${ns.length})\n${ns.map(line).join('\n') || '• None'}\n\nCANCELLED ONLY (${cx.length})\n${cx.map(line).join('\n') || '• None'}`;
  copyText(text, 'List', btn);
}
async function exportVisXlsx() {
  const vs = visState(), rows = vs.shown || [];
  try { await loadXlsx(); } catch (e) { return toast(e.message); }
  const head = ['Client', 'ID', 'No-Shows', 'Cancelled', 'Signed-In Visits', 'Paid Visits', 'Total Visits', 'Dates', 'Repeat (other reports)', 'Contacted', 'Notes'];
  const ws = XLSX.utils.aoa_to_sheet([head, ...rows.map(r => [r.client, r.clientId, num(r.noShows), num(r.cancelled), num(r.signedIn), num(r.paid), num(r.total), visEvents(r, vs.week).map(visEventText).join('; '), vs.week === 'all' ? '' : visRepeat(r, vs.week), bool(r.contacted) ? 'Yes' : '', r.notes || ''])]);
  ws['!cols'] = [{ wch: 26 }, { wch: 14 }, { wch: 10 }, { wch: 10 }, { wch: 15 }, { wch: 11 }, { wch: 12 }, { wch: 50 }, { wch: 20 }, { wch: 10 }, { wch: 30 }];
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'No-shows & cancels');
  const tag = vs.week === 'all' ? 'all' : vs.week.replace('|', '_to_');
  XLSX.writeFile(wb, `kwc-noshows-cancels-${vs.filter.toLowerCase().replace(/[^a-z]+/g, '-')}-${tag}.xlsx`);
}

/* ---- import ---- */
function visDatesFromName(name) {
  const m = String(name).match(/(\d{1,2})[-._/](\d{1,2})[-._/](\d{4})\D+(\d{1,2})[-._/](\d{1,2})[-._/](\d{4})/);
  if (m) return [m[3] + '-' + pad2(+m[2]) + '-' + pad2(+m[1]), m[6] + '-' + pad2(+m[5]) + '-' + pad2(+m[4])];   // Australian d-m-y
  const one = String(name).match(/(\d{1,2})[-._/](\d{1,2})[-._/](\d{4})/);
  if (one) { const d = one[3] + '-' + pad2(+one[2]) + '-' + pad2(+one[1]); return [d, d]; }
  return null;
}
function visParse(sh) {
  const H = sh.headers.map(h => String(h).trim());
  const find = (re, not) => H.findIndex(h => re.test(h) && !(not && not.test(h)));
  const ix = {
    clientId: find(VIS_COLS.clientId),
    client: find(VIS_COLS.client, /\bid\b|#|number/i), first: find(VIS_COLS.first), last: find(VIS_COLS.last),
    paid: find(VIS_COLS.paid), signedIn: find(VIS_COLS.signedIn), noShows: find(VIS_COLS.noShows), cancelled: find(VIS_COLS.cancelled, /late/i), total: find(VIS_COLS.total),
  };
  if (ix.cancelled < 0) ix.cancelled = find(VIS_COLS.cancelled);
  const missing = [];
  if (ix.client < 0 && ix.first < 0) missing.push('Client');
  if (ix.noShows < 0) missing.push('No-Shows');
  if (ix.cancelled < 0) missing.push('Cancelled');
  const rows = [];
  if (!missing.length) sh.rows.forEach(c => {
    const g = i => (i >= 0 && c[i] != null ? c[i] : '');
    let client = ix.client >= 0 ? String(g(ix.client)).trim() : [g(ix.first), g(ix.last)].map(String).filter(s => s.trim()).join(' ');
    if (!client || /^(grand )?totals?\b/i.test(client)) return;
    const r = { client: flipName(client), clientId: String(g(ix.clientId)).trim(), paid: num(g(ix.paid)), signedIn: num(g(ix.signedIn)), noShows: num(g(ix.noShows)), cancelled: num(g(ix.cancelled)) };
    r.total = ix.total >= 0 && String(g(ix.total)).trim() !== '' ? num(g(ix.total)) : r.signedIn + r.noShows + r.cancelled;
    rows.push(r);
  });
  return { rows, missing, headers: H, found: Object.entries(ix).filter(([, v]) => v >= 0).map(([k]) => k) };
}

async function visImportFile(input) {
  const file = input.files[0]; input.value = ''; if (!file) return;
  toast('Reading ' + file.name + '…');
  let sh; try { sh = await readSheet(file); } catch (e) { return toast(e.message); }
  if (sh.headers.some(h => /cancel date\/time/i.test(h))) {   // that's the Cancellations report: use it for dates
    const dt = new DataTransfer(); dt.items.add(file);
    const fake = { files: dt.files, value: '' };
    const rf = renderFees; renderFees = () => {};
    try { await importCancellations(fake); } finally { renderFees = rf; }
    return renderVisits();
  }
  const p = visParse(sh);
  if (p.missing.length) return openModal(`${modalHead('Columns not found')}<p>${esc(file.name)} is missing: <b>${esc(p.missing.join(', '))}</b>.</p>
    <p class="small muted">Columns in the file: ${esc(p.headers.join(', ') || 'none')}.<br>Use Mindbody's <b>Attendance Analysis</b> report exported to Excel.</p>
    <div class="row" style="justify-content:flex-end;margin-top:16px"><button class="btn primary" onclick="closeModal()">OK</button></div>`, 520);
  if (!p.rows.length) return toast('No clients found in ' + file.name);
  const dates = visDatesFromName(file.name) || [addDays(today(), -7), addDays(today(), -1)];
  window._visImport = { rows: p.rows, file: file.name };
  const ns = p.rows.filter(r => r.noShows > 0).length, cx = p.rows.filter(r => r.cancelled > 0).length;
  openModal(`${modalHead('Import attendance report')}
    <p class="small muted" style="margin-top:0">${esc(file.name)}</p>
    <div class="grid g3" style="gap:10px;margin:10px 0 14px">
      <div class="card" style="padding:12px"><div class="lbl">Clients</div><b style="font-size:22px">${p.rows.length}</b></div>
      <div class="card" style="padding:12px"><div class="lbl">No-shows</div><b style="font-size:22px;color:var(--bad)">${ns}</b> <span class="small muted">clients</span></div>
      <div class="card" style="padding:12px"><div class="lbl">Cancelled</div><b style="font-size:22px;color:var(--warn)">${cx}</b> <span class="small muted">clients</span></div>
    </div>
    <div class="f2">
      <div class="field"><label>Report from</label><input class="input" type="date" id="viFrom" value="${dates[0]}" oninput="visImportWarn()"></div>
      <div class="field"><label>Report to</label><input class="input" type="date" id="viTo" value="${dates[1]}" oninput="visImportWarn()"></div>
    </div>
    <div id="viWarn" class="small"></div>
    ${modalFoot('visImportSave()', 'Import ' + p.rows.length + ' clients')}`, 560);
  visImportWarn();
}
function visImportWarn() {
  const k = $('viFrom').value + '|' + $('viTo').value, n = DB.visits.filter(r => visWeekKey(r) === k).length;
  $('viWarn').innerHTML = n ? `<div class="banner" style="margin:0">${I.info.replace('<svg', '<svg style="width:18px;flex:none"')}<div>This date range was already imported (${n} clients). Importing again <b>replaces</b> it, including contacted ticks and notes.</div></div>` : '';
}
async function visImportSave() {
  const imp = window._visImport; if (!imp) return;
  const from = $('viFrom').value, to = $('viTo').value || from;
  if (!from) return toast('Add the report dates');
  if (to < from) return toast('"Report to" is before "Report from"');
  closeModal();
  const old = DB.visits.filter(r => r.weekStart === from && r.weekEnd === to).map(r => r.id);
  if (old.length) await Store.removeMany('visits', old);
  const now = new Date().toISOString();
  await Store.upsertMany('visits', imp.rows.map(r => Object.assign({ id: uid(), weekStart: from, weekEnd: to }, r, { contacted: '', notes: '', file: imp.file, imported: now })));
  window._visImport = null;
  const vs = visState(); vs.week = from + '|' + to; vs.filter = 'Need follow-up'; vs.sel.clear();
  toast(`Imported ${imp.rows.length} clients`); renderVisits();
}
