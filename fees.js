/* ================= NO-SHOW & LATE CANCEL FEES · daily =================
   Worked each day for the day before (one day shown at a time):
   1. Import the Mindbody "Cancellations" report (Excel, .xls/.xlsx).
   2. Import Mindbody's No Show / Late Cancel Fees list as a screenshot.
   FINAL LIST = everyone who cancelled inside the notice window (or after
   class started) + everyone on Mindbody's fee list. Then one invoice
   per client with class date/time, cancel date/time and notice given.
   Loaded before app.js; helpers come from app.js and imports.js. */

const FEE_TYPES = ['Late cancel', 'No-show'];
const FEE_STATUS = ['To charge', 'Charged', 'Waived'];
const FEE_MSG = {
  'Late cancel': 'Hi {Client}, just a friendly note that your {Class} booking on {Class date} at {Class time} was cancelled less than {Hours} hours before the class. As per our cancellation policy, a late-cancel fee of {Amount} has been charged to your {Membership}. If you think this is a mistake, just reply and let us know. See you in the studio soon!',
  'No-show': 'Hi {Client}, we missed you in {Class} on {Class date} at {Class time}! As we didn\'t receive a message or cancellation, a no-show fee of {Amount} has been charged to your {Membership}, as per our booking policy. Please cancel at least {Hours} hours before class next time so we can offer your spot to someone on the waitlist. Hope to see you soon!',
};
const feeHours = () => Number(cfg.feeHours) > 0 ? Number(cfg.feeHours) : 2;
const money = v => { const n = Number(String(v ?? '').replace(/[^0-9.]/g, '')); return isFinite(n) && String(v ?? '').trim() !== '' ? '$' + n.toFixed(2).replace(/\.00$/, '') : ''; };
const num = v => Number(String(v ?? '').replace(/[^0-9.]/g, '')) || 0;
const ruleFor = m => { const k = String(m || '').trim().toLowerCase(); if (!k) return null;
  return DB.feerules.find(r => String(r.membership).trim().toLowerCase() === k)
    || DB.feerules.filter(r => r.membership && k.includes(String(r.membership).trim().toLowerCase())).sort((a, b) => b.membership.length - a.membership.length)[0] || null; };
const mins2txt = m => { m = Math.abs(Math.round(m)); const h = Math.floor(m / 60), r = m % 60; return (h ? h + 'h ' : '') + (r || !h ? r + 'm' : '').trim(); };
const ampm = t => { if (!t) return ''; const [h, m] = t.split(':').map(Number); return ((h % 12) || 12) + ':' + pad2(m) + (h < 12 ? 'am' : 'pm'); };

function askText(title, text, ph) {
  return new Promise(res => {
    openModal(`${modalHead(title)}<p class="muted">${esc(text)}</p><input class="input" id="askT" placeholder="${esc(ph || '')}">
      <div class="row" style="justify-content:flex-end;margin-top:18px"><button class="btn" id="askNo">Cancel</button><button class="btn primary" id="askYes">OK</button></div>`);
    $('askNo').onclick = () => { closeModal(); res(null); };
    $('askYes').onclick = () => { const v = $('askT').value.trim(); closeModal(); res(v); };
    setTimeout(() => $('askT') && $('askT').focus(), 30);
  });
}

function feeMsgText(x) {
  const tpl = (cfg.feeMsgs && cfg.feeMsgs[x.type]) || FEE_MSG[x.type] || FEE_MSG['Late cancel'];
  const vals = { 'Client': String(x.client || '').split(' ')[0], 'Class': x.className || 'class', 'Class date': x.classDate ? parseYmd(x.classDate).toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long' }) : '', 'Class time': ampm(x.classTime), 'Amount': money(x.amount) || '{Amount}', 'Membership': x.membership ? x.membership + ' membership' : 'membership', 'Hours': String(feeHours()) };
  return tpl.replace(/\{([^{}]{1,30})\}/g, (m, k) => vals[k.trim()] !== undefined ? vals[k.trim()] : m);
}
function copyFeeMsg(id, btn) { const x = DB.fees.find(r => r.id === id); if (x) copyText(feeMsgText(x), 'Message', btn); }

function openFeeModal(id) {
  const x = DB.fees.find(r => r.id === id) || { classDate: fState().from, status: 'To charge', type: 'Late cancel' };
  openModal(`${modalHead(x.id ? 'Edit entry' : 'Add entry')}<input type="hidden" id="feId" value="${esc(x.id || '')}">
    <div class="f2">
      <div class="field"><label>Client</label><input class="input" id="feClient" value="${esc(x.client || '')}"></div>
      <div class="field"><label>Class</label><input class="input" id="feClass" value="${esc(x.className || '')}"></div>
      <div class="field"><label>Class date</label><input class="input" type="date" id="feDate" value="${esc(x.classDate || '')}"></div>
      <div class="field"><label>Class time</label><input class="input" type="time" id="feTime" value="${esc(x.classTime || '')}"></div>
      <div class="field"><label>Type</label><select class="input" id="feType">${FEE_TYPES.map(s => `<option ${x.type === s ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
      <div class="field"><label>Membership</label><input class="input" id="feMem" list="feMems" value="${esc(x.membership || '')}"><datalist id="feMems">${DB.feerules.map(r => `<option value="${esc(r.membership)}">`).join('')}</datalist></div>
      <div class="field"><label>Amount</label><input class="input" id="feAmt" value="${esc(x.amount || '')}" placeholder="e.g. 15"></div>
      <div class="field"><label>Status</label><select class="input" id="feStatus">${FEE_STATUS.map(s => `<option ${x.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
    </div>
    <div class="field"><label>Notes</label><textarea class="input" id="feNotes" rows="3">${esc(x.notes || '')}</textarea></div>
    ${modalFoot('saveFeeModal()')}`);
}
async function saveFeeModal() {
  const id = $('feId').value, prev = DB.fees.find(r => r.id === id) || {};
  const client = $('feClient').value.trim(); if (!client) return toast('Add the client name');
  const status = $('feStatus').value;
  const row = Object.assign({}, prev, { id: id || undefined, client, className: $('feClass').value.trim(), classDate: $('feDate').value, classTime: $('feTime').value, type: $('feType').value, membership: $('feMem').value.trim(), amount: $('feAmt').value.trim(), status, notes: $('feNotes').value, chargedOn: status === 'Charged' ? (prev.chargedOn || today()) : '' });
  closeModal(); await Store.upsert('fees', row); renderFees();
}

/* ---- memberships & fee amounts ---- */
function openFeeRules() {
  const rows = DB.feerules.slice().sort((a, b) => String(a.membership).localeCompare(b.membership));
  openModal(`${modalHead('Memberships & fees')}
    <p class="muted small">List each membership you charge fees to, with the late-cancel and no-show amounts. Leave an amount empty if that fee doesn't apply.</p>
    <div class="field"><label>Cancellation window (hours before class)</label><input class="input" type="number" min="0.5" step="0.5" id="frHours" value="${esc(feeHours())}" style="width:120px"></div>
    <table style="margin-top:12px"><thead><tr><th>Membership</th><th style="width:100px">Late cancel $</th><th style="width:100px">No-show $</th><th>How to charge / notes</th><th></th></tr></thead><tbody id="frBody">
      ${rows.map(r => frLine(r)).join('')}${frLine({})}
    </tbody></table>
    <button class="btn sm" style="margin-top:8px" onclick="document.getElementById('frBody').insertAdjacentHTML('beforeend', frLine({}))">${I.plus} Add a row</button>
    ${modalFoot('saveFeeRules()')}`, 820);
}
function frLine(r) {
  return `<tr data-id="${esc(r.id || '')}"><td><input class="input fr-m" value="${esc(r.membership || '')}" placeholder="e.g. Unlimited monthly"></td>
    <td><input class="input fr-l" value="${esc(r.lateFee || '')}" inputmode="decimal"></td><td><input class="input fr-n" value="${esc(r.noShowFee || '')}" inputmode="decimal"></td>
    <td><input class="input fr-x" value="${esc(r.notes || '')}" placeholder="e.g. Mindbody > Client > Sell > Late cancel fee"></td>
    <td><button class="icon" title="Remove" onclick="this.closest('tr').remove()">${I.trash}</button></td></tr>`;
}
async function saveFeeRules() {
  const h = Number($('frHours').value);
  if (h > 0) { cfg.feeHours = h; store(CFG_KEY, cfg); }
  const keep = [], rows = [];
  document.querySelectorAll('#frBody tr').forEach(tr => {
    const m = tr.querySelector('.fr-m').value.trim(); if (!m) return;
    const id = tr.dataset.id || undefined; if (id) keep.push(id);
    rows.push({ id, membership: m, lateFee: tr.querySelector('.fr-l').value.trim(), noShowFee: tr.querySelector('.fr-n').value.trim(), notes: tr.querySelector('.fr-x').value.trim() });
  });
  const gone = DB.feerules.filter(r => !keep.includes(r.id));
  closeModal();
  for (const r of gone) await Store.remove('feerules', r.id);
  if (rows.length) await Store.upsertMany('feerules', rows);
  toast('Memberships saved'); renderFees();
}

/* ---- client message templates ---- */
function openFeeMsgs() {
  const m = cfg.feeMsgs || {};
  openModal(`${modalHead('Client messages')}
    <p class="muted small">The <b>Message</b> button on each charge copies one of these, filled in. You can use {Client}, {Class}, {Class date}, {Class time}, {Amount}, {Membership} and {Hours}. Saved on this device.</p>
    ${FEE_TYPES.map(t => `<div class="field"><label>${t}</label><textarea class="input" rows="6" id="fm_${t === 'No-show' ? 'n' : 'l'}">${esc(m[t] || FEE_MSG[t])}</textarea></div>`).join('')}
    <div class="row between" style="margin-top:18px"><button class="btn" onclick="cfg.feeMsgs={};store(CFG_KEY,cfg);closeModal();toast('Messages reset')">Reset to default</button>
    <div class="row"><button class="btn" onclick="closeModal()">Cancel</button><button class="btn primary" onclick="saveFeeMsgs()">Save</button></div></div>`, 720);
}
function saveFeeMsgs() { cfg.feeMsgs = { 'Late cancel': $('fm_l').value, 'No-show': $('fm_n').value }; store(CFG_KEY, cfg); closeModal(); toast('Messages saved'); }


const feeStd = () => (cfg.feeDefault !== undefined && String(cfg.feeDefault).trim() !== '') ? cfg.feeDefault : '10';
const nm = s => String(s || '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
const hasSrc = (x, s) => String(x.source || '').split('+').includes(s);
const addSrc = (x, s) => hasSrc(x, s) ? x.source : (x.source ? x.source + '+' + s : s);
const findFee = r => DB.fees.find(x => nm(x.client) === nm(r.client) && x.classDate === r.classDate && (!x.classTime || !r.classTime || x.classTime === r.classTime));
const longDT = (d, t) => d ? parseYmd(d).toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) + (t ? ', ' + ampm(t) : '') : '';
function fState() {
  if (!UI.fee || !UI.fee.from) { const d = addDays(today(), -1); UI.fee = { from: d, to: d, view: 'charge', tab: 'list' }; }
  if (UI.fee.to !== UI.fee.from) UI.fee.to = UI.fee.from;   // daily view: one day at a time
  return UI.fee;
}

/* teachers in the Cancellations report ("Tamie S" matches "Tamie Sullivan") */
function isStaff(name) {
  const p = nm(name).split(' '); if (p.length < 1 || !p[0]) return false;
  return [...new Set(DB.fees.map(f => nm(f.teacher)).filter(Boolean))].some(t => {
    const q = t.split(' '); if (q[0] !== p[0]) return false;
    if (q.length === 1) return false;
    const last = q[q.length - 1], pl = p[p.length - 1];
    return last === pl || (last.length === 1 && pl.startsWith(last));
  });
}

/* ---------- what happened, and does it go on the final list ---------- */
function feeInfo(x) {
  const H = feeHours(), [cd, ct] = String(x.cancelledAt || '').split(' ');
  const mins = x.cancelledAt && x.classTime && ct ? (new Date(x.classDate + 'T' + x.classTime) - new Date(cd + 'T' + ct)) / 60000 : NaN;
  const onList = hasSrc(x, 'list'), fromCx = hasSrc(x, 'cancellations'), manual = !x.source;
  const breach = !isNaN(mins) && mins < H * 60;
  let what, notice;
  if (!isNaN(mins)) {
    if (mins < 0) { what = 'No-show'; notice = 'Cancelled ' + mins2txt(mins) + ' after class started'; }
    else if (breach) { what = 'Late cancel'; notice = 'Only ' + mins2txt(mins) + ' notice'; }
    else { what = onList ? (/no.?show/i.test(x.type) ? 'No-show' : 'Late cancel') : 'Early cancel'; notice = mins2txt(mins) + ' notice (early cancel)'; }
  } else { what = /late/i.test(x.type) ? 'Late cancel' : 'No-show'; notice = what === 'No-show' ? 'Didn\'t come, no cancellation' : 'No cancellation time recorded'; }
  const fromAtt = hasSrc(x, 'attendance') && /no.?show|late/i.test(x.type || '');
  const qual = breach || onList || fromAtt || (manual && x.status !== 'No fee');
  const mem = feeMembership(x), memOk = memChargeable(mem);
  const final = qual && memOk !== 'no';
  const flags = [];
  if (onList && !isNaN(mins) && !breach) flags.push('On Mindbody\'s list, but cancelled with ' + H + '+ hours notice. Check before charging');
  if (onList && String(x.amount).trim() !== '' && !num(x.amount)) flags.push('Mindbody shows a $0 fee');
  if (breach && fromCx && !onList) flags.push('Not on Mindbody\'s fee list. Check their membership before charging');
  if (breach && /^early/i.test(x.method || '')) flags.push('Marked "early" in Mindbody. Staff may have waived it');
  if (x.cancelledBy && nm(x.cancelledBy) !== nm(x.client)) flags.push('Cancelled by ' + x.cancelledBy);
  if (qual && memOk === 'unknown') flags.push('Membership not known. Check it\'s one we charge before charging');
  if (isStaff(x.client)) flags.push('Looks like a staff member (teaches classes). Staff are never charged');
  const att = DB.attendance.find(a => nm(a.client) === nm(x.client) && a.date === x.classDate && (!a.classTime || a.classTime === x.classTime));
  if (att && att.status === 'Signed in') flags.push('Signed in on the attendance check');
  const amount = String(x.amount ?? '').trim() !== '' ? x.amount : feeStd();
  return { mins, breach, onList, fromCx, qual, final, mem, memOk, what, notice, flags, amount, std: String(x.amount ?? '').trim() === '' };
}

/* ---------- page ---------- */
function renderFees() {
  const F = fState(), H = feeHours();
  const inWeek = x => x.classDate >= F.from && x.classDate <= F.to;
  const rows = DB.fees.filter(inWeek).map(x => Object.assign({ i: feeInfo(x) }, x))
    .sort((a, b) => String(a.classDate + a.classTime).localeCompare(b.classDate + b.classTime) || a.client.localeCompare(b.client));
  const final = rows.filter(r => r.i.final);
  const toCharge = final.filter(r => r.status !== 'Charged' && r.status !== 'Waived');
  const charged = final.filter(r => r.status === 'Charged'), waived = final.filter(r => r.status === 'Waived');
  const early = rows.filter(r => !r.i.qual), otherMem = rows.filter(r => r.i.qual && r.i.memOk === 'no');
  const nCx = rows.filter(r => hasSrc(r, 'cancellations')).length, nList = rows.filter(r => hasSrc(r, 'list')).length;
  const total = toCharge.reduce((s, r) => s + num(r.i.amount), 0);
  const shown = F.view === 'charge' ? toCharge : F.view === 'charged' ? charged : F.view === 'waived' ? waived : final;
  const isYday = F.from === addDays(today(), -1), isToday = F.from === today();

  $('main').innerHTML = `<div class="inner wide">
    ${modeBanner()}
    <div class="hero maroon">
      <div class="row between" style="align-items:flex-start">
        <div><div class="eyebrow">${esc(cfg.studio)} · Daily fees</div>
          <h1>No-show &amp; <em>late cancel</em></h1>
          <div class="sub">Clients must cancel at least ${H} hours before class. Work it each day for the day before.</div></div>
        <div class="row" style="gap:6px">
          <button class="btn sm" onclick="feeWeek(-1)" title="Previous day">${I.left}</button>
          <div style="min-width:210px;text-align:center"><b>${esc(parseYmd(F.from).toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'short' }))}</b><div class="small" style="opacity:.75">${isYday ? 'Yesterday' : isToday ? 'Today' : esc(F.from.slice(0, 4))}</div></div>
          <button class="btn sm" onclick="feeWeek(1)" title="Next day">${I.right}</button>
          <input type="date" class="input" style="width:auto;background:rgba(255,255,255,.95);color:var(--ink)" value="${F.from}" onchange="if(this.value){UI.fee.from=UI.fee.to=this.value;renderFees()}">
          ${isYday ? '' : `<button class="btn sm" onclick="UI.fee.from=UI.fee.to=addDays(today(),-1);renderFees()">Yesterday</button>`}
        </div>
      </div>
      <div class="stats">
        <div><b>${toCharge.length}</b><span>To charge</span></div>
        <div><b>${money(total) || '$0'}</b><span>To charge</span></div>
        <div><b>${charged.length}</b><span>Charged</span></div>
        <div><b>${waived.length}</b><span>Not charging</span></div>
        <div><b>${early.length}</b><span>Early cancels</span></div>
      </div>
    </div>

    ${feeUndatedHtml()}
    ${feeAttBanner(F)}
    <div class="grid g2 mb">
      <div class="card"><div class="row between"><h3>${I.down2} 1 · Cancellations report</h3>${nCx ? `<span class="pill ok">${nCx} this day</span>` : ''}</div>
        <div class="small muted" style="margin:6px 0 12px">Mindbody → Reports → <b>Cancellations</b> for the day (or several days), then <b>Excel</b>. Choose the .xls file here. Anyone who cancelled less than ${H} hours before class, or after it started, goes on the final list.</div>
        <label class="btn primary block">${I.up || I.down2} Import Cancellations (Excel)<input type="file" class="hide" accept=".xls,.xlsx" onchange="importCancellations(this)"></label></div>
      <div class="card"><div class="row between"><h3>${I.down2} 2 · No-show / late-cancel fee list</h3>${nList ? `<span class="pill ok">${nList} this day</span>` : ''}</div>
        <div class="small muted" style="margin:6px 0 12px">Mindbody → Settings → Clients → <b>No Show / Late Cancel Fees</b>. Put the names (and class date, time, fee type, fee) in your Excel sheet, then import it here. Everyone on it goes on the final list.</div>
        <label class="btn primary block">${I.up || I.down2} Import fee list (Excel)<input type="file" class="hide" accept=".xlsx,.xls,.csv" onchange="importFeeListXlsx(this)"></label>
        <div class="small" style="margin-top:6px;text-align:right"><a href="#" onclick="openScreenImport();return false">Use a screenshot instead</a></div></div>
    </div>

    <div class="card">
      <div class="row between">
        <div class="chips">
          <button class="chip ${F.tab === 'list' ? 'active' : ''}" onclick="UI.fee.tab='list';renderFees()">Final list</button>
          <button class="chip ${F.tab === 'inv' ? 'active' : ''}" onclick="UI.fee.tab='inv';renderFees()">Invoices · ${new Set(toCharge.map(r => nm(r.client))).size}</button>
        </div>
        <div class="row" style="gap:6px">
          <button class="btn sm" onclick="copyFinal(this)">${I.copy} Copy final list</button>
          <button class="btn sm" onclick="exportFeesCsv()">${I.down2} Excel</button>
          <button class="btn sm" onclick="openFeeSettings()">${I.edit} Settings</button>
          ${rows.length ? `<button class="btn sm danger" onclick="clearFeeWeek()">${I.trash} Clear day</button>` : ''}
        </div>
      </div>
      ${F.tab === 'inv' ? invoicesHtml(toCharge) : `
      <div class="row between" style="margin:14px 0 6px;gap:8px"><div class="chips">${[['charge', 'To charge · ' + toCharge.length], ['charged', 'Charged · ' + charged.length], ['waived', 'Not charging · ' + waived.length], ['all', 'All · ' + final.length]].map(([k, l]) => `<button class="chip ${F.view === k ? 'active' : ''}" onclick="UI.fee.view='${k}';renderFees()">${l}</button>`).join('')}</div>
        ${charged.length ? `<button class="btn sm" onclick="logChargedToTask()" title="Adds each charged client to the notes of today's Late cancel / no-show fees task">${I.tasks} Add ${charged.length} charged to today's SOD / EOD task</button>` : ''}</div>
      ${shown.length ? `<div class="tablewrap"><table class="resp" style="min-width:1320px"><thead><tr><th>Class</th><th>Client</th><th>Cancelled</th><th>What happened</th><th>On list</th><th>Membership</th><th>Fee</th><th style="min-width:150px">Notes</th><th style="text-align:center">Invoice</th><th style="text-align:center">Charged</th><th></th></tr></thead><tbody>${shown.map(feeRow).join('')}</tbody></table></div>`
        : `<div class="empty">${rows.length ? 'Nothing here.' : 'Nothing for this day yet. Import the Cancellations report and the fee list Excel, or pick another day.'}</div>`}
      ${otherMem.length ? `<details class="raw" style="margin-top:14px"><summary>Not charged: other memberships · ${otherMem.length}</summary>
        <div class="small muted" style="margin:6px 0">Only ${esc(memRules().join(', '))} are charged. Change this in <a href="#" onclick="openFeeSettings();return false">Settings</a>.</div>
        <div class="tablewrap"><table class="resp" style="min-width:760px;margin-top:8px"><thead><tr><th>Class</th><th>Client</th><th>What happened</th><th>Membership</th></tr></thead><tbody>${otherMem.map(r => `<tr><td style="white-space:nowrap">${esc(longDT(r.classDate, r.classTime))}</td><td><b style="font-weight:600">${esc(r.client)}</b></td><td class="small">${esc(r.i.what)} · ${esc(r.i.notice)}</td><td class="small">${esc(r.i.mem)}</td></tr>`).join('')}</tbody></table></div></details>` : ''}
      ${early.length ? `<details class="raw" style="margin-top:14px"><summary>Early cancels, no fee · ${early.length} (cancelled ${H}+ hours before)</summary>
        <div class="tablewrap"><table class="resp" style="min-width:760px;margin-top:8px"><tbody>${early.map(r => `<tr><td style="white-space:nowrap">${esc(longDT(r.classDate, r.classTime))}</td><td><b style="font-weight:600">${esc(r.client)}</b></td><td class="small">${esc(r.className || '')}</td><td class="small">Cancelled ${esc(longDT(...String(r.cancelledAt).split(' ')))}</td><td class="small muted">${esc(r.i.notice)}</td></tr>`).join('')}</tbody></table></div></details>` : ''}`}
    </div>
    ${pastWeeksHtml()}
  </div>`;
}
/* every day that has a final list, newest first, so past days stay one click away */
function pastWeeksHtml() {
  const F = fState(), days = {};
  DB.fees.forEach(x => { const i = feeInfo(x); if (!i.final || !x.classDate) return; (days[x.classDate] = days[x.classDate] || []).push(Object.assign({ i }, x)); });
  const keys = Object.keys(days).sort().reverse();
  if (!keys.length) return '';
  const show = F.allDays ? keys : keys.slice(0, 14);
  return `<div class="card mt"><h3>${I.cal} Past days</h3>
    <div class="small muted" style="margin-top:2px">Every day with no-shows or late cancels. Open one to see its final list and invoices again, or download it for Excel.</div>
    <div class="tablewrap" style="margin-top:10px"><table class="resp" style="min-width:760px"><thead><tr><th>Day</th><th>On final list</th><th>Still to charge</th><th>Charged</th><th>Not charging</th><th>Invoices sent</th><th></th></tr></thead><tbody>
    ${show.map(d => { const l = days[d], to = l.filter(r => r.status !== 'Charged' && r.status !== 'Waived'), ch = l.filter(r => r.status === 'Charged');
      return `<tr${d === F.from ? ' style="background:var(--soft)"' : ''}><td style="white-space:nowrap"><b>${esc(parseYmd(d).toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }))}</b>${d === F.from ? ' <span class="pill">Showing</span>' : ''}</td>
        <td>${l.length}</td><td>${to.length ? `<span class="pill warn">${to.length} · ${esc(money(to.reduce((s, r) => s + num(r.i.amount), 0)) || '$0')}</span>` : '<span class="pill ok">Done</span>'}</td>
        <td>${ch.length} · ${esc(money(ch.reduce((s, r) => s + num(r.i.amount), 0)) || '$0')}</td><td>${l.filter(r => r.status === 'Waived').length}</td><td>${l.filter(r => bool(r.invoiced)).length}/${l.filter(r => r.status !== 'Waived').length}</td>
        <td style="white-space:nowrap;text-align:right"><button class="btn sm" onclick="UI.fee.from=UI.fee.to='${d}';renderFees();$('main').scrollTop=0">Open</button> <button class="btn sm" onclick="exportFeesCsv('${d}')">${I.down2} Excel</button></td></tr>`; }).join('')}
    </tbody></table></div>
    ${keys.length > show.length ? `<button class="btn sm" style="margin-top:10px" onclick="UI.fee.allDays=true;renderFees()">Show all ${keys.length} days</button>` : ''}</div>`;
}
/* entries saved without a class date: shown at the top of every day until they get one */
function feeUndatedHtml() {
  const l = DB.fees.filter(x => !x.classDate);
  if (!l.length) return '';
  return `<div class="banner" style="border-left-color:var(--bad);background:var(--badSoft)">${I.info.replace('<svg', '<svg style="width:18px;flex:none;color:var(--bad)"')}<div style="flex:1">
    <b>${l.length} entr${l.length === 1 ? 'y has' : 'ies have'} no class date</b>, so they can't show on a day: ${l.map(x => `<a href="#" onclick="openFeeModal('${jsq(x.id)}');return false">${esc(x.client || 'No name')}</a>`).join(', ')}. Click a name to add the date.</div></div>`;
}
function feeRangeTxt(items) {
  const ds = [...new Set(items.map(r => r.classDate).filter(Boolean))].sort();
  const f = d => parseYmd(d).toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long' });
  return ds.length <= 1 ? f(ds[0] || fState().from) : `${shortDate(ds[0])} – ${shortDate(ds[ds.length - 1])}`;
}
function feeRow(r) {
  const i = r.i, id = jsq(r.id), [cd, ct] = String(r.cancelledAt || '').split(' ');
  const pill = i.what === 'No-show' ? 'bad' : i.what === 'Late cancel' ? 'warn' : 'ok';
  return `<tr${r.status === 'Waived' ? ' style="opacity:.6"' : ''}>
    <td style="white-space:nowrap"><b>${esc(ampm(r.classTime) || '—')}</b> ${esc(shortDate(r.classDate))}<div class="small muted">${esc(parseYmd(r.classDate).toLocaleDateString('en-AU', { weekday: 'long' }))}${r.className ? ' · ' + esc(r.className) : ''}</div>${r.teacher ? `<div class="small muted">${esc(r.teacher)}</div>` : ''}</td>
    <td><b style="font-weight:600">${esc(r.client)}</b></td>
    <td style="white-space:nowrap">${cd ? `${esc(ampm(ct))} ${esc(shortDate(cd))}` : '<span class="muted">—</span>'}</td>
    <td style="min-width:150px"><span class="pill ${pill}">${esc(i.what)}</span><div class="small muted" style="margin-top:4px">${esc(i.notice)}</div>
      ${i.flags.map(f => `<div class="small" style="margin-top:4px;color:var(--warn)">⚠ ${esc(f)}</div>`).join('')}</td>
    <td class="small" style="white-space:nowrap">${i.fromCx ? '<div>✓ Cancellations</div>' : ''}${i.onList ? '<div>✓ Fee list</div>' : ''}${hasSrc(r, 'attendance') ? '<div>✓ Attendance</div>' : ''}${!i.fromCx && !i.onList && !hasSrc(r, 'attendance') ? '<span class="muted">Added by hand</span>' : ''}</td>
    <td class="small">${esc(r.membership || r.i.mem || '—')}${r.i.memOk === 'yes' ? ' <span style="color:var(--ok)">✓</span>' : ''}${r.pricing ? `<div class="muted">${esc(r.pricing)}</div>` : ''}</td>
    <td style="white-space:nowrap"><b>${esc(money(i.amount) || '—')}</b>${i.std ? '<div class="small muted">standard</div>' : ''}</td>
    <td><textarea class="input" rows="2" style="min-width:140px;font-size:12.5px;resize:vertical" placeholder="Add a note…" onchange="feeNote('${id}',this)">${esc(r.notes || '')}</textarea></td>
    <td style="text-align:center"><input type="checkbox" class="chk" title="Invoice sent" ${bool(r.invoiced) ? 'checked' : ''} onchange="setFee('${id}',{invoiced:this.checked})"></td>
    <td style="text-align:center"><input type="checkbox" class="chk" title="Charged in Mindbody" ${r.status === 'Charged' ? 'checked' : ''} ${r.status === 'Waived' ? 'disabled' : ''} onchange="setFee('${id}',{status:this.checked?'Charged':'To charge',chargedOn:this.checked?today():''})"></td>
    <td style="white-space:nowrap;text-align:right">
      <button class="icon" title="Copy invoice email for ${esc(r.client)}" onclick="copyInvoice('${jsq(nm(r.client))}',this)">${I.mail}</button><button class="icon" title="Copy invoice SMS for ${esc(r.client)}" onclick="copyInvoice('${jsq(nm(r.client))}',this,'sms')">${I.chat}</button>
      ${r.status === 'Waived' ? `<button class="btn sm" onclick="setFee('${id}',{status:'To charge'})">Restore</button>` : `<button class="btn sm" title="Don't charge" onclick="waiveFee('${id}')">Don't charge</button>`}
      <button class="icon" title="Delete" onclick="deleteFee('${id}')">${I.trash}</button></td></tr>`;
}
async function feeNote(id, el) {
  const x = DB.fees.find(r => r.id === id); if (!x) return;
  await Store.upsert('fees', Object.assign({}, x, { notes: el.value.trim() }));
  el.style.borderColor = 'var(--ok)'; setTimeout(() => { el.style.borderColor = ''; }, 1200); toast('Note saved');
}
async function setFee(id, patch) {
  const x = DB.fees.find(r => r.id === id); if (!x) return;
  const was = x.status === 'Charged';
  const saved = await Store.upsert('fees', Object.assign({}, x, patch));
  const now = saved && saved.status === 'Charged';
  if (now !== was) await feeTaskLog(saved, now);
  renderFees();
}
/* Ticking "Charged" adds a line to today's "Late cancel / no-show fees" task notes
   (SOD / EOD), creating the task if it isn't there yet. Unticking takes the line out. */
function feeTaskLine(f) {
  const i = feeInfo(f);
  return `✓ Charged ${f.client} · ${i.what}${f.className ? ' · ' + f.className : ''} · ${longDT(f.classDate, f.classTime)} · ${money(i.amount) || '$0'}`;
}
/* add every Charged fee in the week shown to today's task in one go (no duplicates) */
async function logChargedToTask() {
  const F = fState(), list = DB.fees.filter(x => x.classDate >= F.from && x.classDate <= F.to && x.status === 'Charged' && feeInfo(x).final)
    .sort((a, b) => String(a.classDate + a.classTime).localeCompare(b.classDate + b.classTime) || a.client.localeCompare(b.client));
  if (!list.length) return toast('No charged fees on this day');
  const t = today(), key = l => l.replace(/ · \$[\d.]+$/, '');
  let task = DB.tasks.find(x => x.date === t && /late.?cancel|no.?show/i.test(x.task || ''));
  const lines = String(task ? task.notes || '' : '').split('\n').filter(l => l.trim());
  let added = 0;
  list.forEach(f => { const l = feeTaskLine(f); if (!lines.some(x => key(x) === key(l))) { lines.push(l); added++; } });
  if (!added) return toast('All ' + list.length + ' charged fees are already in today\'s task');
  if (!task) task = { date: t, task: 'Late cancel / no-show fees', category: 'Fees & Billing', priority: 'Medium', dueDate: t, status: 'Pending', notes: '', completedAt: '', createdAt: new Date().toISOString() };
  await Store.upsert('tasks', Object.assign({}, task, { notes: lines.join('\n') }));
  toast(`Added ${added} charged fee${added === 1 ? '' : 's'} to today's Late cancel / no-show fees task`);
}
async function feeTaskLog(f, on) {
  const t = today(), line = feeTaskLine(f), key = l => l.replace(/ · \$[\d.]+$/, '');
  const isFeeTask = x => /late.?cancel|no.?show/i.test(x.task || '');
  let task = DB.tasks.find(x => x.date === t && isFeeTask(x));
  const lines = String(task ? task.notes || '' : '').split('\n').filter(l => l.trim());
  const rest = lines.filter(l => key(l) !== key(line));
  if (on) rest.push(line);
  if (!task && !on) return;
  if (!task) task = { date: t, task: 'Late cancel / no-show fees', category: 'Fees & Billing', priority: 'Medium', dueDate: t, status: 'Pending', notes: '', completedAt: '', createdAt: new Date().toISOString() };
  await Store.upsert('tasks', Object.assign({}, task, { notes: rest.join('\n') }));
  toast(on ? 'Charged · added to today\'s Late cancel / no-show fees task' : 'Removed from today\'s fees task');
}
async function waiveFee(id) {
  const why = await askText('Don\'t charge this one?', 'It moves to "Not charging". Add a reason for the record (optional).', 'e.g. staff member, sick, waived by Piper');
  if (why === null) return;
  const x = DB.fees.find(r => r.id === id); await Store.upsert('fees', Object.assign({}, x, { status: 'Waived', notes: why || x.notes || '' })); renderFees();
}
async function deleteFee(id) {
  const x = DB.fees.find(r => r.id === id); if (!x) return;
  if (!(await confirmBox('Delete this row?', `${x.client} · ${longDT(x.classDate, x.classTime)}`))) return;
  await Store.remove('fees', id); renderFees();
}
function feeWeek(n) { const F = fState(); F.from = F.to = addDays(F.from, n); renderFees(); }
async function clearFeeWeek() {
  const F = fState(), ids = DB.fees.filter(x => x.classDate >= F.from && x.classDate <= F.to).map(x => x.id);
  if (!(await confirmBox('Clear ' + ids.length + ' rows for this day?', 'Removes all imported rows, charged ticks, invoice ticks and notes for ' + longDate(F.from) + '.', 'Clear day'))) return;
  for (const id of ids) await Store.remove('fees', id);
  renderFees();
}

/* ---------- invoices: one per client for the week ---------- */
function clientGroups(list) {
  const g = {}; list.forEach(r => { (g[nm(r.client)] = g[nm(r.client)] || []).push(r); }); return g;
}
function invoiceText(items) {
  const H = feeHours(), first = String(items[0].client).split(' ')[0], F = fState();
  const total = items.reduce((s, r) => s + num(r.i.amount), 0);
  const lines = items.map((r, n) => {
    const [cd, ct] = String(r.cancelledAt || '').split(' ');
    return `${n + 1}. ${r.i.what.toUpperCase()}${r.className ? ' · ' + r.className : ''}\n   Class: ${longDT(r.classDate, r.classTime)}\n   ${cd ? 'Cancelled: ' + longDT(cd, ct) + ' (' + r.i.notice.replace(/^Only /, '') + ')' : 'Cancelled: not cancelled (did not attend)'}\n   Fee: ${money(r.i.amount) || '$0'}`;
  }).join('\n\n');
  return `Subject: Late cancellation / no-show fee · ${feeRangeTxt(items)}\n\nHi ${first},\n\nAs per our booking policy, classes need to be cancelled at least ${H} hours before the start time. A fee applies to late cancellations (less than ${H} hours' notice) and no-shows. The following ${items.length === 1 ? 'booking' : 'bookings'} on ${feeRangeTxt(items)} ${items.length === 1 ? 'was' : 'were'} not cancelled in time:\n\n${lines}\n\nTotal: ${money(total) || '$0'}, charged to your account on file.\n\nEARLY CANCEL REMINDER: to avoid a fee, please cancel through the app or let us know at least ${H} hours before your class. This also frees up your spot for someone on the waitlist.\n\nIf you think something here isn't right, just reply to this email and we'll look into it.\n\nKind regards,\n${cfg.me || 'The team'}\n${cfg.studio}`;
}
/* short text message version of the invoice */
function invoiceSms(items) {
  const H = feeHours(), first = String(items[0].client).split(' ')[0];
  const total = items.reduce((s, r) => s + num(r.i.amount), 0);
  const day = (d, t) => d ? parseYmd(d).toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' }) + (t ? ' ' + ampm(t) : '') : '';
  const one = r => { const [cd, ct] = String(r.cancelledAt || '').split(' ');
    return `${r.i.what === 'No-show' ? 'no-show' : 'late cancel'} for ${r.className ? r.className + ' on ' : ''}${day(r.classDate, r.classTime)}${cd ? ` (cancelled ${day(cd, ct)})` : ''} · ${money(r.i.amount) || '$0'}`; };
  const solo = r => { const [cd, ct] = String(r.cancelledAt || '').split(' ');
    return `a ${money(r.i.amount) || '$0'} ${r.i.what === 'No-show' ? 'no-show' : 'late cancel'} fee has been charged to your account on file for ${r.className ? r.className + ' on ' : ''}${day(r.classDate, r.classTime)}${cd ? ` (cancelled ${day(cd, ct)})` : ''}.`; };
  const body = items.length === 1 ? solo(items[0])
    : `these fees have been charged to your account on file:\n${items.map(r => '• ' + one(r)).join('\n')}\nTotal: ${money(total) || '$0'}`;
  return `Hi ${first}, it's ${cfg.me || 'the team'} from ${cfg.studio || 'KWC'}. Just a heads up that ${body}\n\nPlease cancel at least ${H} hours before class to avoid a fee. If you think this isn't right, just reply and we'll look into it. Thanks!`;
}
function invoicesHtml(toCharge) {
  const g = clientGroups(toCharge), keys = Object.keys(g);
  if (!keys.length) return '<div class="empty" style="margin-top:14px">No invoices to send for this day.</div>';
  const F = fState(); F.invMode = F.invMode || {};
  return `<div class="small muted" style="margin:12px 0">One invoice per client, with every class they missed or late-cancelled on this day. Choose <b>Email</b> or <b>SMS</b>, copy it into Mindbody (or your email / phone), then tick <b>Sent</b>.</div>
    <div class="grid g2">${keys.map(k => { const items = g[k], sent = items.every(r => bool(r.invoiced)), sms = F.invMode[k] === 'sms';
      return `<div class="card" style="box-shadow:none"><div class="row between"><div><b>${esc(items[0].client)}</b><div class="small muted">${items.length} item${items.length === 1 ? '' : 's'} · ${esc(money(items.reduce((s, r) => s + num(r.i.amount), 0)) || '$0')}</div></div>
        <label class="row small" style="gap:6px"><input type="checkbox" class="chk" ${sent ? 'checked' : ''} onchange="markInvoiced('${jsq(k)}',this.checked)"> Sent</label></div>
        <div class="row between" style="margin-top:10px;gap:8px">
          <div class="chips"><button class="chip ${sms ? '' : 'active'}" onclick="fState().invMode['${jsq(k)}']='email';renderFees()">${I.mail} Email</button><button class="chip ${sms ? 'active' : ''}" onclick="fState().invMode['${jsq(k)}']='sms';renderFees()">${I.chat} SMS</button></div>
          <div class="row" style="gap:6px"><button class="btn sm ${sms ? '' : 'primary'}" onclick="copyInvoice('${jsq(k)}',this)">${I.copy} Copy email</button><button class="btn sm ${sms ? 'primary' : ''}" onclick="copyInvoice('${jsq(k)}',this,'sms')">${I.copy} Copy SMS</button></div></div>
        ${sms ? `<div class="small muted" style="margin-top:6px">${invoiceSms(items).length} characters${invoiceSms(items).length > 160 ? ` · ${Math.ceil(invoiceSms(items).length / 153)} SMS parts` : ''}</div>` : ''}
        <pre class="small" style="white-space:pre-wrap;font-family:inherit;background:var(--soft);border:1px solid var(--line);border-radius:10px;padding:10px 12px;margin:8px 0 0;max-height:260px;overflow:auto">${esc(sms ? invoiceSms(items) : invoiceText(items))}</pre></div>`; }).join('')}</div>`;
}
function weekToCharge() {
  const F = fState();
  return DB.fees.filter(x => x.classDate >= F.from && x.classDate <= F.to).map(x => Object.assign({ i: feeInfo(x) }, x))
    .filter(r => r.i.final && r.status !== 'Waived' && r.status !== 'Charged')
    .sort((a, b) => String(a.classDate + a.classTime).localeCompare(b.classDate + b.classTime));
}
function copyInvoice(key, btn, mode) {
  const items = weekToCharge().filter(r => nm(r.client) === key);
  if (!items.length) return toast('Nothing to invoice for this client on this day');
  copyText(mode === 'sms' ? invoiceSms(items) : invoiceText(items), mode === 'sms' ? 'SMS' : 'Email', btn);
}
async function markInvoiced(key, on) {
  const items = weekToCharge().filter(r => nm(r.client) === key);
  await Store.upsertMany('fees', items.map(r => { const o = Object.assign({}, r); delete o.i; o.invoiced = on; return o; }));
  renderFees();
}
function copyFinal(btn) {
  const F = fState(), list = weekToCharge();
  const text = `No-show / late cancel final list · ${longDate(F.from)}\n\n` + (list.length ? list.map((r, n) => {
    const [cd, ct] = String(r.cancelledAt || '').split(' ');
    return `${n + 1}. ${r.client} · ${r.i.what} · ${money(r.i.amount) || '$0'}\n   Class: ${longDT(r.classDate, r.classTime)}${r.className ? ' · ' + r.className : ''}\n   ${cd ? 'Cancelled: ' + longDT(cd, ct) + ' · ' + r.i.notice : r.i.notice}`;
  }).join('\n') + `\n\nTotal to charge: ${money(list.reduce((s, r) => s + num(r.i.amount), 0))}` : 'Nobody to charge.');
  copyText(text, 'Final list', btn);
}
function exportFeesCsv(week) {
  const F = week ? { from: week, to: week } : fState();
  const head = ['Class date', 'Class time', 'Client', 'Class', 'Teacher', 'Cancelled date', 'Cancelled time', 'Notice', 'What happened', 'On Cancellations', 'On fee list', 'Membership', 'Pricing option', 'Fee', 'Status', 'Invoice sent', 'Notes / flags'];
  const q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  const rows = DB.fees.filter(x => x.classDate >= F.from && x.classDate <= F.to).map(x => Object.assign({ i: feeInfo(x) }, x)).filter(r => r.i.final)
    .sort((a, b) => String(a.classDate + a.classTime).localeCompare(b.classDate + b.classTime))
    .map(r => { const [cd, ct] = String(r.cancelledAt || '').split(' ');
      return [dmy(r.classDate), ampm(r.classTime), r.client, r.className, r.teacher, cd ? dmy(cd) : '', ampm(ct), r.i.notice, r.i.what, r.i.fromCx ? 'Yes' : '', r.i.onList ? 'Yes' : '', r.membership, r.pricing, money(r.i.amount), r.status === 'Waived' ? 'Not charging' : r.status || 'To charge', bool(r.invoiced) ? 'Yes' : '', [r.notes, ...r.i.flags].filter(Boolean).join(' · ')].map(q).join(','); });
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + [head.map(q).join(','), ...rows].join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  a.download = F.from === F.to ? `kwc-fees-${F.from}.csv` : `kwc-fees-${F.from}-to-${F.to}.csv`; a.click();
}
function openFeeSettings() {
  openModal(`${modalHead('Fee settings')}
    <div class="f2"><div class="field"><label>Notice needed (hours)</label><input class="input" type="number" min="0" step="0.5" id="fsH" value="${esc(feeHours())}"></div>
      <div class="field"><label>Standard fee (when Mindbody's fee isn't known)</label><input class="input" id="fsF" value="${esc(feeStd())}"></div></div>
    <div class="field" style="margin-top:12px"><label>Charge fees only for these memberships (one per line)</label>
      <textarea class="input" id="fsM" rows="8">${esc(memRules().join('\n'))}</textarea>
      <div class="small muted" style="margin-top:4px">A client's membership or pricing option must contain every word and number on one line. For example "3 connect 169" matches "3 Connect Classes per Week - $169 Monthly". Leave empty to charge every membership.</div></div>
    <div class="row between" style="margin-top:18px"><button class="btn" onclick="closeModal();openFeeMsgs()">${I.chat} Client messages</button>
      <div class="row"><button class="btn" onclick="closeModal()">Cancel</button><button class="btn primary" onclick="saveFeeSettings()">Save</button></div></div>`);
}

function saveFeeSettings() {
  try {
    cfg.feeHours = +$('fsH').value || 2;
    cfg.feeMems = $('fsM').value.split(/\r?\n/).map(x => x.trim()).filter(Boolean);
    if (!cfg.feeMems.length) cfg.feeMems = ['*'];
    cfg.feeDefault = $('fsF').value.replace(/[^0-9.]/g, '');
    localStorage.setItem(CFG_KEY, JSON.stringify(cfg));
  } catch (e) { return toast('Settings not saved: ' + (e.message || e)); }
  closeModal(); renderFees(); toast('Settings saved');
}

/* ---------- 1. Cancellations report (Excel) ---------- */
async function importCancellations(input) {
  const file = input.files[0]; input.value = ''; if (!file) return;
  if (!/\.xlsx?$/i.test(file.name)) return toast('Choose the Cancellations Excel file (.xls or .xlsx)');
  toast('Reading ' + file.name + '…');
  let sh; try { sh = await readSheet(file); } catch (e) { return toast(e.message); }
  const low = sh.headers.map(h => String(h).trim().toLowerCase()), col = n => low.indexOf(n);
  const ix = { cx: col('cancel date/time'), by: col('cancelled by'), date: col('date'), time: col('time'), type: col('type'), teacher: col('teacher'), client: col('client'), method: col('method') };
  if (ix.cx < 0 || ix.date < 0 || ix.time < 0 || ix.client < 0)
    return toast('This isn\'t the Mindbody Cancellations report. It needs the columns Cancel Date/Time, Date, Time and Client.');
  const g = (r, k) => ix[k] < 0 ? '' : r[ix[k]];
  const out = [], seen = new Set(); let added = 0, merged = 0, skipped = 0;
  sh.rows.forEach(r => {
    const client = String(g(r, 'client') || '').replace(/\s+/g, ' ').trim();
    const cd = parseDT(g(r, 'date'), 'dmy'), ct = parseDT(g(r, 'time'), 'dmy'), cx = parseDT(g(r, 'cx'), 'dmy');
    if (!client || !cd.d) { skipped++; return; }
    const rec = { client, classDate: cd.d, classTime: ct.t || cd.t, className: String(g(r, 'type') || '').trim(), teacher: String(g(r, 'teacher') || '').trim(),
      cancelledAt: cx.d ? (cx.d + ' ' + (cx.t || '')).trim() : '', cancelledBy: String(g(r, 'by') || '').trim(), method: String(g(r, 'method') || '').trim() };
    const k = nm(rec.client) + rec.classDate + rec.classTime; if (seen.has(k)) return; seen.add(k);
    const ex = findFee(rec);
    if (ex) { out.push(Object.assign({}, ex, { classTime: ex.classTime || rec.classTime, className: ex.className || rec.className, teacher: rec.teacher, cancelledAt: rec.cancelledAt || ex.cancelledAt, cancelledBy: rec.cancelledBy, method: rec.method, source: addSrc(ex, 'cancellations') })); merged++; }
    else { out.push(Object.assign({ id: uid(), type: '', membership: '', pricing: '', amount: '', status: 'To charge', chargedOn: '', invoiced: false, notes: '', source: 'cancellations', createdAt: new Date().toISOString() }, rec)); added++; }
  });
  if (!out.length) return toast('No rows found in ' + file.name);
  await Store.upsertMany('fees', out);
  jumpToWeek(out.map(r => r.classDate));
  const late = out.filter(r => feeInfo(r).breach).length;
  toast(`Cancellations: ${out.length} rows (${late} broke the ${feeHours()}-hour rule)${merged ? ', ' + merged + ' merged' : ''}`);
  renderFees();
}
/* after an import, show the week the file is mostly about (past classes first:
   the Cancellations report also lists future classes that were cancelled early) */
function jumpToWeek(dates) {
  const F = fState(), t = today(); if (!dates.length) return;
  const past = dates.filter(d => d <= t), pool = past.length ? past : dates;
  const count = {}; pool.forEach(d => { count[d] = (count[d] || 0) + 1; });
  const best = Object.keys(count).sort((a, b) => count[b] - count[a] || b.localeCompare(a))[0];
  if (best === F.from) return;
  F.from = F.to = best;
}

/* ---------- 2. No Show / Late Cancel Fees list (screenshot) ---------- */
let SCR = [];
function openScreenImport() {
  SCR = [];
  openModal(`${modalHead('Import the fee list screenshot')}
    <div class="small muted" style="margin-top:6px">In Mindbody open <b>Settings → Clients → No Show / Late Cancel Fees</b> for the day. Screenshot the <b>Member Details</b> table from Name to Fee type (Win + Shift + S), then <b>press Ctrl + V</b> here or choose the image. More than one page? Add each screenshot before importing.</div>
    <label class="btn primary" style="margin-top:12px">${I.up || I.down2} Choose screenshot<input type="file" class="hide" accept="image/*" multiple onchange="[...this.files].reduce((p,f)=>p.then(()=>scrImage(f)),Promise.resolve());this.value=''"></label>
    <div id="scrMsg" class="small muted" style="margin-top:12px"></div>
    <div id="scrPrev"></div>
    ${modalFoot('scrFinish()', 'Import to final list')}`, 1000);
  const box = document.querySelector('#modal .box'); box.setAttribute('tabindex', '-1'); box.focus();
  box.addEventListener('paste', e => { const it = [...((e.clipboardData || {}).items || [])].find(x => x.type.startsWith('image/')); if (it) { e.preventDefault(); scrImage(it.getAsFile()); } });
}
async function scrImage(file) {
  if (!file) return;
  if (!/^image\//.test(file.type)) return toast('Choose an image file (PNG or JPG screenshot)');
  const msg = $('scrMsg');
  try {
    msg.textContent = 'Loading the screenshot reader…'; await loadTess();
    msg.textContent = 'Reading the screenshot… 0%';
    const canvas = await prepImage(file);
    const { data } = await Tesseract.recognize(canvas, 'eng', { logger: m => { if (m.status === 'recognizing text' && $('scrMsg')) $('scrMsg').textContent = 'Reading the screenshot… ' + Math.round(m.progress * 100) + '%'; } });
    const rows = parseScreen(data.text);
    scrAdd(rows, rows.length ? '' : 'Couldn\'t find any rows in that image. Make sure each row is in the screenshot from Name to Fee type.');
  } catch (e) { msg.textContent = e.message || String(e); }
}
function scrAdd(rows, note) {
  const k = r => nm(r.client) + '|' + r.classDate + '|' + r.classTime;
  rows.forEach(r => { if (!SCR.some(x => k(x) === k(r))) SCR.push(r); });
  if ($('scrMsg')) $('scrMsg').innerHTML = note ? esc(note) : `<b>${SCR.length}</b> row${SCR.length === 1 ? '' : 's'} read. Check them against Mindbody and fix anything the reader got wrong.`;
  const f = (i, key, w, type) => `<input class="input" style="padding:5px 7px;font-size:12.5px;${w ? 'width:' + w + 'px' : ''}" ${type ? 'type="' + type + '"' : ''} value="${esc(SCR[i][key])}" onchange="SCR[${i}].${key}=this.value">`;
  $('scrPrev').innerHTML = SCR.length ? `<div class="tablewrap" style="margin-top:8px"><table style="min-width:1120px;font-size:12.5px"><tr><th>Name</th><th>Class date</th><th>Time</th><th>Pricing option</th><th>Membership</th><th>Cancelled</th><th>At</th><th>Fee</th><th>Fee type</th><th></th></tr>
    ${SCR.map((r, i) => `<tr><td>${f(i, 'client', 150)}</td><td>${f(i, 'classDate', 140, 'date')}</td><td>${f(i, 'classTime', 105, 'time')}</td><td>${f(i, 'pricing', 150)}</td><td>${f(i, 'membership', 160)}</td><td>${f(i, 'cancelDate', 140, 'date')}</td><td>${f(i, 'cancelTime', 105, 'time')}</td><td>${f(i, 'fee', 62)}</td>
      <td><select class="input" style="padding:5px 7px;font-size:12.5px;width:auto" onchange="SCR[${i}].status=this.value">${['Late Cancel', 'No Show'].map(s => `<option ${r.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select></td>
      <td><button class="icon" onclick="SCR.splice(${i},1);scrAdd([], '')">${I.x}</button></td></tr>`).join('')}</table></div>` : '';
}
async function scrFinish() {
  if (!SCR.length) return toast('Add a screenshot first');
  const out = []; let added = 0, merged = 0;
  SCR.forEach(r => {
    const rec = { client: r.client.trim(), classDate: r.classDate, classTime: r.classTime };
    const type = /late/i.test(r.status) ? 'Late cancel' : 'No-show', cx = r.cancelDate ? (r.cancelDate + ' ' + (r.cancelTime || '')).trim() : '';
    const ex = findFee(rec) || out.find(x => nm(x.client) === nm(rec.client) && x.classDate === rec.classDate && x.classTime === rec.classTime);
    if (ex) { Object.assign(ex, { classTime: ex.classTime || r.classTime, type, membership: r.membership, pricing: r.pricing, amount: r.fee, cancelledAt: ex.cancelledAt || cx, source: addSrc(ex, 'list') }); if (!out.includes(ex)) out.push(Object.assign({}, ex)); merged++; }
    else { out.push(Object.assign({ id: uid(), className: '', teacher: '', cancelledBy: '', method: '', status: 'To charge', chargedOn: '', invoiced: false, notes: '', createdAt: new Date().toISOString() }, rec, { type, membership: r.membership, pricing: r.pricing, amount: r.fee, cancelledAt: cx, source: 'list' })); added++; }
  });
  closeModal();
  await Store.upsertMany('fees', out.map(o => { const c = Object.assign({}, o); delete c.i; return c; }));
  jumpToWeek(out.map(r => r.classDate));
  toast(`Fee list: ${added} new, ${merged} matched to the Cancellations report`); renderFees();
}


/* ---------- fee list from Excel (replaces the screenshot) ----------
   Reads any sheet with a name column; also class date/time, pricing option,
   membership, cancellation time, fee and fee type when they're there.
   Rows go into the same check-and-edit preview the screenshot used. */
async function importFeeListXlsx(input) {
  const file = input.files[0]; input.value = ''; if (!file) return;
  toast('Reading ' + file.name + '…');
  let sh; try { sh = await readSheet(file); } catch (e) { return toast(e.message); }
  const H = sh.headers.map(h => String(h).trim().toLowerCase());
  const find = (re, not) => H.findIndex(h => re.test(h) && !(not && not.test(h)));
  const ix = {
    client: find(/^(name|client|client name|member|member name|full name|customer)$/), first: find(/^first/), last: find(/^last|surname/),
    date: find(/date/, /cancel/), time: find(/^(class )?time$|start/, /cancel/),
    pricing: find(/pricing/), membership: find(/membership/),
    cx: find(/cancel/), cxTime: -1, fee: find(/^fees?$|amount|fee \(|fee amount|charge/, /type/), type: find(/fee type|^type$|no.?show|late/),
  };
  if (ix.client < 0) ix.client = find(/name|client/, /first|last|staff|teacher|instructor|class/);
  if (ix.client < 0 && ix.first < 0) return toast('Couldn\'t find a Name column in ' + file.name + '. Columns found: ' + sh.headers.join(', '));
  const F = fState(), rows = [];
  let noDate = 0;
  sh.rows.forEach(r => {
    const g = i => (i >= 0 && r[i] != null ? r[i] : '');
    let client = ix.client >= 0 ? String(g(ix.client)).trim() : [g(ix.first), g(ix.last)].map(String).filter(x => x.trim()).join(' ');
    if (!client || /^(grand )?totals?\b/i.test(client)) return;
    if (client.includes(',')) client = client.split(',').map(x => x.trim()).filter(Boolean).reverse().join(' ');
    const d = parseDT(g(ix.date), 'dmy'), t = ix.time >= 0 ? parseDT(g(ix.time), 'dmy') : { t: '' }, c = parseDT(g(ix.cx), 'dmy');
    if (!d.d) noDate++;
    const typ = String(g(ix.type));
    rows.push({ client, classDate: d.d || F.from, classTime: t.t || d.t || '', pricing: String(g(ix.pricing)).trim(), membership: String(g(ix.membership)).trim(),
      cancelDate: c.d || '', cancelTime: c.t || '', fee: String(g(ix.fee)).replace(/[^0-9.]/g, ''), status: /late/i.test(typ) ? 'Late Cancel' : /no.?show/i.test(typ) ? 'No Show' : (c.d ? 'Late Cancel' : 'No Show') });
  });
  if (!rows.length) return toast('No names found in ' + file.name);
  openScreenImport();
  document.querySelector('#modal h2').textContent = 'Import the fee list · ' + file.name;
  const intro = document.querySelector('#modal .box > .small.muted'), pick = document.querySelector('#modal .box > label.btn');
  if (intro) intro.innerHTML = 'Check each row, fix anything that needs it, then import. Everyone here goes on the final list.';
  if (pick) pick.remove();
  scrAdd(rows, '');
  if (noDate) $('scrMsg').innerHTML = `<b>${rows.length}</b> row${rows.length === 1 ? '' : 's'} read. <span style="color:var(--bad)">${noDate} had no class date, so they're set to ${esc(shortDate(F.from))} (the day shown). Fix the dates below if you know them.</span>`;
}

/* ---------- link with the Attendance page ----------
   1. No-shows / late cancels typed in on the Attendance report go straight onto the fee list.
   2. A banner shows clients the Attendance report says no-showed or cancelled this week
      who aren't on the fee list yet. */
async function syncVisitFees(v) {
  if (!v) return;
  const tag = 'v:' + v.id, now = new Date().toISOString();
  const ev = (typeof visManual === 'function' ? visManual(v) : []).filter(e => e.date);
  const out = [], keep = new Set();
  ev.forEach(e => {
    const cx = String(e.cx || '').trim();
    let type = e.kind === 'No-show' ? 'No-show' : 'Late cancel';
    if (e.kind === 'Cancelled') { if (!cx) return; const m = e.time ? (new Date(e.date + 'T' + e.time) - new Date(cx.replace(' ', 'T'))) / 60000 : NaN; if (!(m < feeHours() * 60)) return; }
    const rec = { client: v.client, classDate: e.date, classTime: e.time || '' };
    const ex = findFee(rec);
    if (ex) { keep.add(ex.id); out.push(Object.assign({}, ex, { classTime: ex.classTime || rec.classTime, cancelledAt: ex.cancelledAt || cx, className: ex.className || e.cls || '', type: ex.type || type, source: addSrc(ex, 'attendance') })); }
    else { const id = uid(); keep.add(id); out.push(Object.assign({ id, className: e.cls || '', teacher: '', cancelledBy: '', method: '', membership: '', pricing: '', amount: '', status: 'To charge', chargedOn: '', invoiced: false, notes: '', createdAt: now }, rec, { type, cancelledAt: cx, source: 'attendance', attendanceId: tag })); }
  });
  const gone = DB.fees.filter(f => f.attendanceId === tag && f.source === 'attendance' && !keep.has(f.id) && f.status === 'To charge').map(f => f.id);
  if (out.length) await Store.upsertMany('fees', out);
  if (gone.length) await Store.removeMany('fees', gone);
  if (out.length || gone.length) toast(`Fees page updated: ${out.length} on the fee list${gone.length ? ', ' + gone.length + ' removed' : ''}`);
}
function feeAttBanner(F) {
  if (!DB.visits || !DB.visits.length) return '';
  const rep = DB.visits.filter(v => v.weekStart <= F.to && v.weekEnd >= F.from && (num(v.noShows) + num(v.cancelled)) > 0);
  if (!rep.length) return '';
  const key = s => nm(String(s).includes(',') ? String(s).split(',').reverse().join(' ') : s).split(' ').sort().join(' ');
  const wk = [rep.reduce((a, v) => v.weekStart < a ? v.weekStart : a, F.from), rep.reduce((a, v) => v.weekEnd > a ? v.weekEnd : a, F.to)];
  const onFees = new Set(DB.fees.filter(x => x.classDate >= wk[0] && x.classDate <= wk[1]).map(x => key(x.client)));
  const ns = rep.filter(v => num(v.noShows) > 0 && !onFees.has(key(v.client)));
  const cx = rep.filter(v => !num(v.noShows) && num(v.cancelled) > 0 && !onFees.has(key(v.client)));
  const nsAll = rep.filter(v => num(v.noShows) > 0).length;
  return `<div class="banner">${I.info.replace('<svg', '<svg style="width:18px;flex:none"')}<div style="flex:1">
    <b>Attendance report for the week of ${esc(shortDate(wk[0]))} – ${esc(shortDate(wk[1]))}:</b> ${nsAll} client${nsAll === 1 ? '' : 's'} no-showed and ${rep.filter(v => num(v.cancelled) > 0).length} cancelled.
    ${ns.length ? `<div style="margin-top:4px"><b style="color:var(--bad)">No-shows that week not on the fee list yet (${ns.length}):</b> ${ns.map(v => esc(v.client)).join(', ')}. Add their dates on the Attendance page and they come over here automatically.</div>` : '<div style="margin-top:4px">Every no-show from that Attendance report is on the fee list. ✓</div>'}
    ${cx.length ? `<div class="small muted" style="margin-top:4px">Cancelled, not here yet (${cx.length}): ${cx.slice(0, 15).map(v => esc(v.client)).join(', ')}${cx.length > 15 ? '…' : ''}. Import the Cancellations report to check who cancelled late.</div>` : ''}
    </div><a class="btn sm" href="#/attendance">Open Attendance</a></div>`;
}


/* ---------- which memberships get charged ----------
   Default list from Renzel (Dec 2026). Each line matches when every word and
   number on it appears in the client's membership / pricing option. */
const FEE_MEMS_DEFAULT = [
  '3 classes per week $39',
  '3 Connect classes per week $169 monthly',
  '3 Connect classes per week $195 monthly',
  'Gym & Pilates membership',
  'Gym membership',
  'Unlimited Connect classes per week $59',
  'Unlimited membership',
];
const memRules = () => { const m = cfg.feeMems; if (Array.isArray(m) && m.length) return m[0] === '*' ? [] : m; return FEE_MEMS_DEFAULT; };
const MEM_STOP = new Set(['per', 'a', 'the', 'and', 'of', 'membership', 'memberships', 'monthly', 'month', 'week', 'weekly', 'wk', 'pw', 'p', 'w', 'x']);
const memTokens = s => String(s || '').toLowerCase().replace(/\$/g, ' ').replace(/(\d+)\.00\b/g, '$1').replace(/[^a-z0-9]+/g, ' ').split(' ').filter(t => t && !MEM_STOP.has(t));
function memMatch(text, rule) {
  const have = memTokens(text), want = memTokens(rule);
  if (!want.length) return false;
  return want.every(w => have.some(h => /^\d+$/.test(w) ? h === w : (h === w || h.startsWith(w.replace(/(es|s)$/, '')))));
}
/* yes / no / unknown */
function memChargeable(mem) {
  const rules = memRules();
  if (!rules.length) return 'yes';
  if (!String(mem || '').trim()) return 'unknown';
  return rules.some(r => memMatch(mem, r)) ? 'yes' : 'no';
}
/* the row's own membership, else one from the same client's other rows (fee list, attendance) */
function feeMembership(x) {
  const own = [x.membership, x.pricing].filter(v => String(v || '').trim()).join(' · ');
  if (own) return own;
  const k = nm(x.client);
  const f = DB.fees.find(o => o !== x && nm(o.client) === k && (String(o.membership || '').trim() || String(o.pricing || '').trim()));
  if (f) return [f.membership, f.pricing].filter(v => String(v || '').trim()).join(' · ');
  const a = DB.attendance.find(o => nm(o.client) === k && String(o.membership || '').trim());
  return a ? a.membership : '';
}
