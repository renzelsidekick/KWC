/* ================= DAILY ATTENDANCE CHECK =================
   Paste the day's bookings (from Mindbody or Excel), then confirm who came.
   Bookings with no sign-in are flagged so instructors can confirm them.
   No-shows and late cancels go to the Fees charge list in one click. */

const ATT_STATUS = ['Needs check', 'Signed in', 'No-show', 'Late cancel', 'Excused'];
const ATT_PILL = { 'Needs check': 'warn', 'Signed in': 'ok', 'No-show': 'maroon', 'Late cancel': 'tan', 'Excused': '' };
const isChargeable = a => a.status === 'No-show' || a.status === 'Late cancel';

function attState() {
  UI.att = UI.att || { date: today(), filter: 'All', tab: 'report', sel: new Set() };
  return UI.att;
}
function attTabs() {
  const t = attState().tab;
  return `<div class="chips" style="margin-bottom:14px">
    <button class="chip ${t === 'report' ? 'active' : ''}" onclick="attState().tab='report';renderAttendance()">No-shows &amp; cancellations</button>
    <button class="chip ${t === 'daily' ? 'active' : ''}" onclick="attState().tab='daily';renderAttendance()">Daily sign-in check</button></div>`;
}
const attDay = d => DB.attendance.filter(a => a.date === d)
  .sort((a, b) => String(a.classTime).localeCompare(b.classTime) || String(a.className).localeCompare(b.className) || String(a.client).localeCompare(b.client));

function renderAttendance() {
  if (attState().tab === 'report') return renderVisits();
  const st = attState(), d = st.date, rows = attDay(d);
  const cnt = s => rows.filter(a => a.status === s).length;
  const toSend = rows.filter(a => isChargeable(a) && !a.feeId);
  const shown = st.filter === 'All' ? rows : st.filter === 'To charge' ? toSend : rows.filter(a => a.status === st.filter);
  const shownIds = new Set(shown.map(a => a.id));
  [...st.sel].forEach(id => { if (!shownIds.has(id)) st.sel.delete(id); });
  st.shown = shown;
  const allSel = shown.length > 0 && shown.every(a => st.sel.has(a.id)), someSel = st.sel.size > 0;
  const groups = {};
  shown.forEach(a => { const k = [a.classTime, a.className, a.instructor].join('|'); (groups[k] = groups[k] || []).push(a); });

  $('main').innerHTML = `<div class="inner" style="max-width:1180px">
    ${modeBanner()}
    ${attTabs()}
    <div class="hero maroon">
      <div class="eyebrow">${esc(cfg.studio)} · Daily sign-in check</div>
      <h1>Attendance <em>check</em></h1>
      <div class="sub">${esc(longDate(d))}${d === today() ? ' · today' : ''}</div>
      <div class="stats">
        <div><b>${rows.length}</b><span>Bookings</span></div>
        <div><b>${cnt('Signed in')}</b><span>Signed in</span></div>
        <div><b>${cnt('Needs check')}</b><span>No sign-in yet</span></div>
        <div><b>${cnt('No-show')}</b><span>No-shows</span></div>
        <div><b>${cnt('Late cancel')}</b><span>Late cancels</span></div>
      </div>
      <div class="row" style="margin-top:16px">
        <button class="btn sm" onclick="attShift(-1)">${I.left}</button>
        <input type="date" class="input" style="width:auto;background:rgba(255,255,255,.95);color:var(--ink)" value="${d}" onchange="attState().date=this.value||today();renderAttendance()">
        <button class="btn sm" onclick="attShift(1)">${I.right}</button>
        ${d !== today() ? `<button class="btn sm" onclick="attState().date=today();renderAttendance()">Today</button>` : ''}
        <span style="flex:1"></span>
        <button class="btn tan" onclick="openAttPaste()">${I.down2} Paste bookings</button>
        <button class="btn" onclick="openAttModal()">${I.plus} Add one</button>
      </div>
    </div>

    ${rows.length ? `<div class="grid g3 mb">
      <div class="card"><div class="lbl">1 · Chase missing sign-ins</div>
        <p class="small muted" style="margin:6px 0 10px">${cnt('Needs check') ? `${cnt('Needs check')} booking${cnt('Needs check') === 1 ? '' : 's'} with no sign-in. Copy a message for the instructors' group chat.` : 'Every booking has been checked.'}</p>
        <button class="btn ${cnt('Needs check') ? 'primary' : ''} block" onclick="copyAttReminder(this)" ${cnt('Needs check') ? '' : 'disabled'}>${I.copy} Copy instructor message</button></div>
      <div class="card"><div class="lbl">2 · Send fees to charge</div>
        <p class="small muted" style="margin:6px 0 10px">${toSend.length ? `${toSend.length} no-show or late cancel not on the charge list yet.` : 'Nothing new to charge for this day.'}</p>
        <button class="btn ${toSend.length ? 'primary' : ''} block" onclick="attSendFees()" ${toSend.length ? '' : 'disabled'}>${I.move} Add ${toSend.length || ''} to charge list</button></div>
      <div class="card"><div class="lbl">3 · Report the day</div>
        <p class="small muted" style="margin:6px 0 10px">Share the day's summary, or download it for Excel.</p>
        <div class="row"><button class="btn" onclick="copyAttSummary(this)">${I.copy} Summary</button><button class="btn" onclick="exportAttCsv('day')">${I.down2} Excel</button><button class="btn" onclick="exportAttCsv('all')" title="Every day">All days</button></div></div>
    </div>` : ''}

    <div class="card">
      <div class="row between"><h3>${I.list} Bookings</h3>
        <div class="chips">${['All', 'Needs check', 'Signed in', 'No-show', 'Late cancel', 'Excused', 'To charge'].map(s => `<button class="chip ${st.filter === s ? 'active' : ''}" onclick="attState().filter='${s}';renderAttendance()">${s}${s === 'Needs check' && cnt(s) ? ' · ' + cnt(s) : ''}</button>`).join('')}</div></div>
      ${shown.length ? `<div class="row" style="margin-top:12px;gap:10px">
        <label class="row small" style="gap:8px;cursor:pointer"><input type="checkbox" id="attAll" ${allSel ? 'checked' : ''} onchange="attSelectAll(this.checked)"> <b>Select all${st.filter === 'All' ? '' : ' shown'}</b> (${shown.length})</label>
        <span style="flex:1"></span>
        ${someSel ? `<span class="small muted">${st.sel.size} selected</span><button class="btn sm danger" onclick="attDeleteSelected()">${I.trash} Delete selected</button>` : ''}
        <button class="btn sm danger" onclick="attDeleteDay()">${I.trash} Delete all for this day</button></div>` : ''}
      ${rows.length ? (Object.keys(groups).length ? Object.keys(groups).map(k => attGroup(k, groups[k])).join('') : '<div class="empty">Nothing matches this filter.</div>')
        : `<div class="empty" style="padding:34px 10px">
            <div style="font-weight:600;color:var(--ink)">No bookings for this day yet.</div>
            <div class="small" style="margin:6px 0 14px">In Mindbody, open the day's class list or attendance report, copy the table, and paste it here.<br>A plain list of names works too.</div>
            <button class="btn primary" onclick="openAttPaste()">${I.down2} Paste bookings</button></div>`}
    </div>
  </div>`;
  const ab = $('attAll'); if (ab) ab.indeterminate = someSel && !allSel;
}

function attGroup(k, list) {
  const [time, cls, ins] = k.split('|');
  const need = list.filter(a => a.status === 'Needs check').length;
  return `<div style="margin-top:16px">
    <div class="row between" style="padding:8px 2px;border-bottom:1px solid var(--line)">
      <div><b>${esc(ampm(time) || 'No time')}</b> · ${esc(cls || 'Class')}${ins ? ` <span class="muted">with ${esc(ins)}</span>` : ''}</div>
      <div class="row small">${need ? `<span class="pill warn">${need} not signed in</span>` : '<span class="pill ok">All checked</span>'}
        ${need ? `<button class="btn sm" onclick="attBulk('${jsq(k)}','Signed in')">Mark rest signed in</button>` : ''}</div></div>
    <div class="tablewrap"><table style="min-width:820px"><tbody>${list.map(attRow).join('')}</tbody></table></div></div>`;
}
function attRow(a) {
  const fee = a.feeId && DB.fees.find(f => f.id === a.feeId);
  const btn = (s, label) => `<button class="chip ${a.status === s ? 'active' : ''}" onclick="attSet('${jsq(a.id)}','${s}')">${label}</button>`;
  const on = attState().sel.has(a.id);
  return `<tr style="${on ? 'background:var(--tanSoft)' : ''}">
    <td style="width:34px"><input type="checkbox" ${on ? 'checked' : ''} onchange="attToggle('${jsq(a.id)}',this.checked)"></td>
    <td style="width:26%"><b>${esc(a.client)}</b>${a.membership ? `<div class="small muted">${esc(a.membership)}</div>` : ''}</td>
    <td><div class="chips">${btn('Signed in', '✓ Came')}${btn('No-show', 'No-show')}${btn('Late cancel', 'Late cancel')}${btn('Excused', 'Excused')}</div></td>
    <td style="width:16%">${a.status === 'Needs check' ? '<span class="pill warn">No sign-in</span>' : `<span class="pill ${ATT_PILL[a.status] || ''}">${esc(a.status)}</span>`}
      ${fee ? `<div class="small muted" style="margin-top:4px"><a href="#/fees">Fee: ${esc(fee.status.toLowerCase())}</a></div>` : isChargeable(a) ? '<div class="small" style="margin-top:4px;color:var(--bad)">Not on charge list</div>' : ''}</td>
    <td style="width:22%"><input class="input" value="${esc(a.notes || '')}" placeholder="Note…" onchange="attNote('${jsq(a.id)}',this.value)"></td>
    <td class="nowrap" style="text-align:right"><button class="icon" title="Edit" onclick="openAttModal('${jsq(a.id)}')">${I.edit}</button><button class="icon" title="Delete" onclick="attDelete('${jsq(a.id)}')">${I.trash}</button></td></tr>`;
}

function attShift(n) { const s = attState(); s.date = addDays(s.date, n); renderAttendance(); }
async function attSet(id, status) {
  const a = DB.attendance.find(x => x.id === id); if (!a) return;
  if (a.status === status) status = 'Needs check';
  await Store.upsert('attendance', Object.assign({}, a, { status }));
  renderAttendance();
}
async function attNote(id, v) { const a = DB.attendance.find(x => x.id === id); if (a) await Store.upsert('attendance', Object.assign({}, a, { notes: v })); }
async function attBulk(k, status) {
  const list = attDay(attState().date).filter(a => [a.classTime, a.className, a.instructor].join('|') === k && a.status === 'Needs check');
  if (!(await confirmBox('Mark as signed in?', `${list.length} booking${list.length === 1 ? '' : 's'} in this class will be marked as came.`, 'Mark signed in'))) return;
  await Store.upsertMany('attendance', list.map(a => Object.assign({}, a, { status })));
  renderAttendance();
}
function attToggle(id, on) { const s = attState().sel; on ? s.add(id) : s.delete(id); renderAttendance(); }
function attSelectAll(on) { const st = attState(); st.sel.clear(); if (on) (st.shown || []).forEach(a => st.sel.add(a.id)); renderAttendance(); }
async function attDeleteSelected() {
  const st = attState(), list = (st.shown || []).filter(a => st.sel.has(a.id));
  if (!list.length) return;
  const names = list.map(a => a.client);
  if (!(await confirmBox(`Delete ${list.length} booking${list.length === 1 ? '' : 's'}?`, `${names.slice(0, 8).join(', ')}${names.length > 8 ? ` and ${names.length - 8} more` : ''}\n\nThis can't be undone.`, `Delete ${list.length}`))) return;
  await Store.removeMany('attendance', list.map(a => a.id));
  st.sel.clear(); toast(`Deleted ${list.length} booking${list.length === 1 ? '' : 's'}`); renderAttendance();
}
async function attDeleteDay() {
  const st = attState(), list = attDay(st.date);
  if (!list.length) return;
  if (!(await confirmBox(`Delete all ${list.length} bookings for this day?`, `${longDate(st.date)}\n\nEvery booking on this day is removed (fees already on the charge list stay there). This can't be undone.`, 'Delete all'))) return;
  await Store.removeMany('attendance', list.map(a => a.id));
  st.sel.clear(); toast(`Deleted ${list.length} bookings`); renderAttendance();
}
async function attDelete(id) {
  const a = DB.attendance.find(x => x.id === id); if (!a) return;
  if (!(await confirmBox('Delete this booking?', `${a.client} · ${ampm(a.classTime)} ${a.className || ''}`))) return;
  await Store.remove('attendance', id); renderAttendance();
}

/* ---- send no-shows and late cancels to the Fees charge list ---- */
async function attSendFees() {
  const list = attDay(attState().date).filter(a => isChargeable(a) && !a.feeId);
  if (!list.length) return;
  const fees = [], updates = [];
  list.forEach(a => {
    const id = uid(), rule = ruleFor(a.membership);
    let mins = '';
    if (a.status === 'Late cancel' && a.cancelledAt && a.classTime) mins = Math.round((new Date(a.date + 'T' + a.classTime) - new Date(String(a.cancelledAt).replace(' ', 'T'))) / 60000);
    fees.push({ id, classDate: a.date, classTime: a.classTime, client: a.client, className: a.className, type: a.status, membership: rule ? rule.membership : a.membership,
      amount: rule ? (a.status === 'No-show' ? rule.noShowFee : rule.lateFee) : '', status: 'To charge', chargedOn: '', cancelledAt: a.cancelledAt || '',
      minutesBefore: isFinite(mins) ? mins : '', notes: a.notes || '', attendanceId: a.id, createdAt: new Date().toISOString() });
    updates.push(Object.assign({}, a, { feeId: id }));
  });
  await Store.upsertMany('fees', fees);
  await Store.upsertMany('attendance', updates);
  const noAmt = fees.filter(f => !f.amount).length;
  toast(`${fees.length} added to the charge list${noAmt ? ` (${noAmt} need an amount)` : ''}`);
  renderAttendance();
}

/* ---- messages ---- */
function copyAttReminder(btn) {
  const d = attState().date, list = attDay(d).filter(a => a.status === 'Needs check');
  const by = {};
  list.forEach(a => { const k = [a.classTime, a.className, a.instructor].join('|'); (by[k] = by[k] || []).push(a.client); });
  const lines = Object.keys(by).map(k => { const [t, c, i] = k.split('|'); return `• ${ampm(t) || ''} ${c || 'Class'}${i ? ' (' + i + ')' : ''}: ${by[k].join(', ')}`; });
  const text = `Hi team! Quick sign-in check for ${longDate(d)} 😊\n\nThese bookings weren't signed in. Can you let me know if they came to class?\n\n${lines.join('\n')}\n\nA reminder to sign everyone in on Mindbody at the start of each class, so we don't charge anyone a no-show fee by mistake. Thank you! 🙏`;
  copyText(text, 'Message', btn);
}
function copyAttSummary(btn) {
  const d = attState().date, rows = attDay(d), c = s => rows.filter(a => a.status === s);
  const names = s => c(s).map(a => `• ${a.client} (${ampm(a.classTime)} ${a.className || ''})${a.membership ? ' · ' + a.membership : ''}`).join('\n');
  const text = `Attendance check · ${longDate(d)}\n\nBookings: ${rows.length}\nSigned in: ${c('Signed in').length}\nStill no sign-in: ${c('Needs check').length}\nNo-shows: ${c('No-show').length}\nLate cancels: ${c('Late cancel').length}\nExcused: ${c('Excused').length}`
    + (c('No-show').length ? `\n\nNO-SHOWS\n${names('No-show')}` : '') + (c('Late cancel').length ? `\n\nLATE CANCELS\n${names('Late cancel')}` : '') + (c('Needs check').length ? `\n\nWAITING ON INSTRUCTORS\n${names('Needs check')}` : '');
  copyText(text, 'Summary', btn);
}
function exportAttCsv(scope) {
  const d = attState().date;
  const rows = scope === 'day' ? attDay(d) : DB.attendance.slice().sort((a, b) => String(a.date + a.classTime).localeCompare(b.date + b.classTime));
  const head = ['Date', 'Time', 'Class', 'Instructor', 'Client', 'Membership', 'Status', 'Fee status', 'Notes'];
  const q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  const csv = '﻿' + [head.join(','), ...rows.map(a => { const f = a.feeId && DB.fees.find(x => x.id === a.feeId);
    return [dmy(a.date), ampm(a.classTime), a.className, a.instructor, a.client, a.membership, a.status === 'Needs check' ? 'No sign-in' : a.status, f ? f.status : '', a.notes].map(q).join(','); })].join('\r\n');
  const el = document.createElement('a'); el.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  el.download = scope === 'day' ? `kwc-attendance-${d}.csv` : `kwc-attendance-all-${today()}.csv`; el.click();
}

/* ---- add / edit one ---- */
function openAttModal(id) {
  const a = DB.attendance.find(x => x.id === id) || { date: attState().date, status: 'Needs check' };
  openModal(`${modalHead(a.id ? 'Edit booking' : 'Add a booking')}<input type="hidden" id="atId" value="${esc(a.id || '')}">
    <div class="f2">
      <div class="field"><label>Client</label><input class="input" id="atClient" value="${esc(a.client || '')}"></div>
      <div class="field"><label>Membership</label><input class="input" id="atMem" list="atMems" value="${esc(a.membership || '')}"><datalist id="atMems">${DB.feerules.map(r => `<option value="${esc(r.membership)}">`).join('')}</datalist></div>
      <div class="field"><label>Date</label><input class="input" type="date" id="atDate" value="${esc(a.date || '')}"></div>
      <div class="field"><label>Class time</label><input class="input" type="time" id="atTime" value="${esc(a.classTime || '')}"></div>
      <div class="field"><label>Class</label><input class="input" id="atClass" value="${esc(a.className || '')}"></div>
      <div class="field"><label>Instructor</label><input class="input" id="atIns" value="${esc(a.instructor || '')}"></div>
      <div class="field"><label>Status</label><select class="input" id="atStatus">${ATT_STATUS.map(s => `<option ${a.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
      <div class="field"><label>Cancelled at (late cancels)</label><input class="input" type="datetime-local" id="atCx" value="${esc(String(a.cancelledAt || '').replace(' ', 'T'))}"></div>
    </div>
    <div class="field"><label>Notes</label><input class="input" id="atNotes" value="${esc(a.notes || '')}"></div>
    ${modalFoot('saveAttModal()')}`);
}
async function saveAttModal() {
  const id = $('atId').value, prev = DB.attendance.find(x => x.id === id) || {};
  const client = $('atClient').value.trim(); if (!client) return toast('Add the client name');
  const row = Object.assign({}, prev, { id: id || undefined, client, membership: $('atMem').value.trim(), date: $('atDate').value || attState().date, classTime: $('atTime').value, className: $('atClass').value.trim(), instructor: $('atIns').value.trim(), status: $('atStatus').value, cancelledAt: $('atCx').value.replace('T', ' '), notes: $('atNotes').value });
  closeModal(); await Store.upsert('attendance', row); attState().date = row.date; renderAttendance();
}

/* ---- paste from Mindbody / Excel ---- */
function openAttPaste() {
  openModal(`${modalHead('Paste bookings')}
    <p class="small muted">Copy the class list or attendance report from Mindbody (or rows from Excel) and paste it below, <b>including the header row</b>. The app finds the client, class, time, instructor, membership and sign-in columns by their names.<br>
    No table? Paste one client name per line and fill in the class details below.</p>
    <textarea class="input" id="apText" rows="10" placeholder="Client&#9;Class&#9;Time&#9;Staff&#9;Pricing option&#9;Status&#10;Jane Smith&#9;Reformer&#9;6:00 AM&#9;Kate&#9;Unlimited&#9;Signed in"></textarea>
    <div class="f2">
      <div class="field"><label>Date</label><input class="input" type="date" id="apDate" value="${esc(attState().date)}"></div>
      <div class="field"><label>Class time (if not in the paste)</label><input class="input" type="time" id="apTime"></div>
      <div class="field"><label>Class (if not in the paste)</label><input class="input" id="apClass"></div>
      <div class="field"><label>Instructor (if not in the paste)</label><input class="input" id="apIns"></div>
    </div>
    <div id="apPrev" class="small muted" style="margin-top:12px"></div>
    ${modalFoot('saveAttPaste()', 'Add bookings')}`, 760);
  const upd = () => { const r = parseAttPaste(); $('apPrev').innerHTML = r.rows.length ? `Found <b>${r.rows.length}</b> booking${r.rows.length === 1 ? '' : 's'}${r.cols.length ? ' · columns: ' + esc(r.cols.join(', ')) : ''}. ${r.rows.filter(x => x.status === 'Needs check').length} without a sign-in.` : ''; };
  $('apText').oninput = upd;
}

function to24(t) {
  const m = String(t || '').trim().match(/(\d{1,2})(?::|\.)?(\d{2})?\s*([ap])\.?m?\.?/i) || String(t || '').trim().match(/^(\d{1,2}):(\d{2})/);
  if (!m) return '';
  let h = Number(m[1]); const min = Number(m[2] || 0), ap = (m[3] || '').toLowerCase();
  if (ap === 'p' && h < 12) h += 12; if (ap === 'a' && h === 12) h = 0;
  return h > 23 || min > 59 ? '' : pad2(h) + ':' + pad2(min);
}
function toYmd(s) {
  s = String(s || '').trim(); let m;
  if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return m[1] + '-' + pad2(+m[2]) + '-' + pad2(+m[3]);
  if ((m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})/))) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return y + '-' + pad2(+m[2]) + '-' + pad2(+m[1]); } // Australian d/m/y
  return '';
}
function mapStatus(v) {
  v = String(v || '').toLowerCase().trim();
  if (!v) return '';
  if (/late/.test(v)) return 'Late cancel';
  if (/no.?show|absent|missed|did not attend|dna/.test(v)) return 'No-show';
  if (/early|cancel/.test(v)) return 'SKIP';
  if (/signed|attended|checked|present|visit|completed|^yes$|^y$|^x$|✓|✔|true/.test(v)) return 'Signed in';
  return '';
}
function parseAttPaste() {
  const text = ($('apText') || {}).value || '', defDate = $('apDate').value || attState().date;
  const lines = text.split(/\r?\n/).filter(l => l.trim());
  if (!lines.length) return { rows: [], cols: [] };
  const sep = lines[0].includes('\t') ? '\t' : (lines[0].split(',').length > 2 ? ',' : null);
  const def = { date: defDate, classTime: to24($('apTime').value), className: $('apClass').value.trim(), instructor: $('apIns').value.trim() };
  const rows = [], cols = [];
  if (sep) {
    const split = l => sep === ',' ? l.match(/("([^"]|"")*"|[^,]*)(,|$)/g).slice(0, -1).map(c => c.replace(/,$/, '').replace(/^"|"$/g, '').replace(/""/g, '"')) : l.split('\t');
    const head = split(lines[0]).map(h => h.trim().toLowerCase());
    const find = re => head.findIndex(h => re.test(h));
    const ix = {
      first: find(/^first/), last: find(/^last|surname/),
      client: find(/^(client|name|client name|customer|member|full name)$|client/),
      cls: find(/class|service|description|session/), time: find(/time|start/), date: find(/date/),
      ins: find(/staff|instructor|teacher|trainer|coach/), mem: find(/pricing|membership|series|payment|pass|option|package/),
      status: find(/status|signed|sign.?in|attend|visit type|checked|cancel|no.?show/),
    };
    const hasName = ix.client >= 0 || ix.first >= 0;
    Object.entries({ Client: ix.client >= 0 ? ix.client : ix.first, Class: ix.cls, Time: ix.time, Date: ix.date, Instructor: ix.ins, Membership: ix.mem, 'Sign-in': ix.status }).forEach(([k, v]) => { if (v >= 0) cols.push(k); });
    (hasName ? lines.slice(1) : lines).forEach(l => {
      const c = split(l), g = i => (i >= 0 && c[i] !== undefined ? String(c[i]).trim() : '');
      let client = ix.client >= 0 && ix.client !== ix.first ? g(ix.client) : [g(ix.first), g(ix.last)].filter(Boolean).join(' ');
      if (!hasName) client = c[0].trim();
      if (!client || /^total/i.test(client)) return;
      if (client.includes(',')) client = client.split(',').map(s => s.trim()).filter(Boolean).reverse().join(' '); // "Smith, Jane" → "Jane Smith"
      const st = mapStatus(g(ix.status)); if (st === 'SKIP') return;
      rows.push({ date: toYmd(g(ix.date)) || def.date, classTime: to24(g(ix.time)) || def.classTime, className: g(ix.cls) || def.className, instructor: g(ix.ins) || def.instructor, client, membership: g(ix.mem), status: st || 'Needs check' });
    });
  } else {
    lines.forEach(l => {
      let client = l.replace(/^[-•*\d.)\s]+/, '').trim(), st = '';
      const m = client.match(/\s[-–:]\s*(.+)$/); if (m && mapStatus(m[1])) { st = mapStatus(m[1]); client = client.slice(0, m.index).trim(); }
      if (st === 'SKIP' || !client) return;
      rows.push(Object.assign({}, def, { client, membership: '', status: st || 'Needs check' }));
    });
  }
  return { rows, cols };
}
async function saveAttPaste() {
  const { rows } = parseAttPaste();
  if (!rows.length) return toast('No bookings found in the paste');
  const key = a => [a.date, a.classTime, String(a.className).toLowerCase(), String(a.client).toLowerCase()].join('|');
  const have = new Map(DB.attendance.map(a => [key(a), a]));
  const out = []; let dup = 0;
  rows.forEach(r => {
    const ex = have.get(key(r));
    if (ex) { dup++; if (r.status !== 'Needs check' && ex.status === 'Needs check') out.push(Object.assign({}, ex, { status: r.status, membership: ex.membership || r.membership })); }
    else { const n = Object.assign({ id: uid(), notes: '', feeId: '', cancelledAt: '' }, r); out.push(n); have.set(key(n), n); }
  });
  closeModal();
  if (out.length) await Store.upsertMany('attendance', out);
  attState().date = rows[0].date;
  toast(`${rows.length - dup} added${dup ? `, ${dup} already there` : ''}`);
  renderAttendance();
}
