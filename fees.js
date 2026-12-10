/* ================= FEES · no-show and late-cancel =================
   Loaded before app.js. Uses its helpers ($, esc, DB, Store, cfg, I, ...) at run time.
   Fee amounts and memberships are studio data, so they live in the Sheet (feerules),
   not in this public file. */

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


/* Work out the outcome of a booking. Dates/times are studio-local, so plain Date maths is fine. */
function feeVerdict(c) {
  const hours = feeHours();
  if (!c.classDate || !c.classTime) return { kind: 'need', text: 'Enter the class date and time.' };
  const classAt = new Date(c.classDate + 'T' + c.classTime);
  const rule = ruleFor(c.membership);
  const amtOf = type => rule ? (type === 'No-show' ? rule.noShowFee : rule.lateFee) : '';
  if (c.what === 'noshow') return { kind: 'charge', type: 'No-show', amount: amtOf('No-show'), text: 'No message and did not attend, so this is a <b>no-show</b>.' };
  if (!c.cancelDate || !c.cancelTime) return { kind: 'need', text: 'Enter when they cancelled or messaged.' };
  const cancelAt = new Date(c.cancelDate + 'T' + c.cancelTime);
  const mins = (classAt - cancelAt) / 60000;
  if (mins < 0) return { kind: 'charge', type: 'No-show', amount: amtOf('No-show'), mins, text: `They cancelled <b>${mins2txt(mins)} after</b> the class started, so treat it as a <b>no-show</b>.` };
  if (mins >= hours * 60) return { kind: 'ok', mins, text: `They cancelled <b>${mins2txt(mins)} before</b> class. That's at least ${hours} hours, so <b>no fee</b>.` };
  return { kind: 'charge', type: 'Late cancel', amount: amtOf('Late cancel'), mins, text: `They cancelled only <b>${mins2txt(mins)} before</b> class, inside the ${hours}-hour window, so this is a <b>late cancel</b>.` };
}

function renderFees() {
  UI.fee = UI.fee || { filter: 'To charge', q: '', chk: null };
  const f = UI.fee, t = today();
  if (!f.chk) f.chk = { client: '', className: '', classDate: t, classTime: '', what: 'cancel', cancelDate: t, cancelTime: '', membership: (DB.feerules[0] || {}).membership || '', notes: '' };
  const month = t.slice(0, 7);
  const mRows = DB.fees.filter(x => String(x.classDate || '').startsWith(month));
  const toCharge = DB.fees.filter(x => x.status === 'To charge');
  const chargedM = mRows.filter(x => x.status === 'Charged');
  const q = f.q.trim().toLowerCase();
  const rows = DB.fees.filter(x => (f.filter === 'All' || x.status === f.filter) && (!q || [x.client, x.className, x.membership, x.notes].join(' ').toLowerCase().includes(q)))
    .sort((a, b) => String(b.classDate + b.classTime).localeCompare(a.classDate + a.classTime));
  const c = f.chk;
  $('main').innerHTML = `<div class="inner" style="max-width:1180px">
    ${modeBanner()}
    <div class="hero maroon">
      <div class="eyebrow">${esc(cfg.studio)} · Booking policy</div>
      <h1>No-show &amp; <em>late cancel</em></h1>
      <div class="sub">Clients must cancel or message at least ${feeHours()} hours before class. Otherwise the fee is charged to their membership.</div>
      <div class="stats">
        <div><b>${toCharge.length}</b><span>To charge</span></div>
        <div><b>${chargedM.length}</b><span>Charged this month</span></div>
        <div><b>${money(chargedM.reduce((s, x) => s + num(x.amount), 0)) || '$0'}</b><span>Charged this month</span></div>
        <div><b>${mRows.filter(x => x.status === 'Waived').length}</b><span>Waived this month</span></div>
      </div>
      <div class="row" style="margin-top:16px">
        <button class="btn tan" onclick="openFeeRules()">${I.edit} Memberships &amp; fees</button>
        <button class="btn" onclick="openFeeMsgs()">${I.chat} Client messages</button>
        <button class="btn" onclick="exportFeesCsv()">${I.down2} Export CSV</button>
      </div>
    </div>

    ${DB.feerules.length ? '' : `<div class="banner">${I.info.replace('<svg', '<svg style="width:18px;flex:none"')}<div style="flex:1"><b>Add your memberships and fee amounts first.</b> The checker uses them to fill in the amount to charge.</div><button class="btn sm" onclick="openFeeRules()">Add</button></div>`}

    <div class="grid g-main">
      <div class="card">
        <h3>${I.q} Should I charge?</h3>
        <div class="small muted">Fill in the booking and the checker applies the ${feeHours()}-hour rule.</div>
        <div class="f2">
          <div class="field"><label>Client</label><input class="input" id="fcClient" value="${esc(c.client)}" placeholder="First and last name"></div>
          <div class="field"><label>Class</label><input class="input" id="fcClass" value="${esc(c.className)}" placeholder="e.g. Reformer Flow"></div>
          <div class="field"><label>Class date</label><input class="input" type="date" id="fcCDate" value="${esc(c.classDate)}"></div>
          <div class="field"><label>Class time</label><input class="input" type="time" id="fcCTime" value="${esc(c.classTime)}"></div>
        </div>
        <div class="field"><label>What happened?</label>
          <div class="chips">
            <button class="chip ${c.what === 'cancel' ? 'active' : ''}" onclick="feeChk('what','cancel')">They cancelled or messaged</button>
            <button class="chip ${c.what === 'noshow' ? 'active' : ''}" onclick="feeChk('what','noshow')">No message, didn't come</button>
          </div></div>
        ${c.what === 'cancel' ? `<div class="f2">
          <div class="field"><label>Cancelled / messaged on</label><input class="input" type="date" id="fcXDate" value="${esc(c.cancelDate)}"></div>
          <div class="field"><label>At</label><input class="input" type="time" id="fcXTime" value="${esc(c.cancelTime)}"></div></div>` : ''}
        <div class="f2">
          <div class="field"><label>Membership</label><select class="input" id="fcMem"><option value="">Pick a membership…</option>${DB.feerules.map(r => `<option ${r.membership === c.membership ? 'selected' : ''}>${esc(r.membership)}</option>`).join('')}</select></div>
          <div class="field"><label>Notes</label><input class="input" id="fcNotes" value="${esc(c.notes)}" placeholder="Optional"></div>
        </div>
        <div id="fcResult" style="margin-top:14px"></div>
      </div>

      <div class="card">
        <h3>${I.book} How it works</h3>
        <div class="prose small" style="margin-top:8px">
          <p><b>Late cancel:</b> the client cancels or messages <b>less than ${feeHours()} hours</b> before class.</p>
          <p><b>No-show:</b> the client doesn't come and didn't cancel or message at all. A cancel after the class started also counts as a no-show.</p>
          <p><b>No fee:</b> the client cancels or messages ${feeHours()} hours or more before class.</p>
          <p>Fees are charged to the client's <b>membership</b>, using the amount set for that membership.</p>
        </div>
        <div class="lbl" style="margin-top:14px">Memberships</div>
        ${DB.feerules.length ? `<table style="margin-top:6px"><thead><tr><th>Membership</th><th>Late</th><th>No-show</th></tr></thead><tbody>${DB.feerules.map(r => `<tr><td><b>${esc(r.membership)}</b>${r.notes ? `<div class="small muted">${esc(r.notes)}</div>` : ''}</td><td>${esc(money(r.lateFee) || '–')}</td><td>${esc(money(r.noShowFee) || '–')}</td></tr>`).join('')}</tbody></table>` : '<div class="empty small" style="margin-top:6px">None yet.</div>'}
      </div>
    </div>

    <div class="card mt">
      <div class="row between"><h3>${I.list} Charge list</h3>
        <div class="row"><div class="chips">${[...FEE_STATUS, 'All'].map(s => `<button class="chip ${f.filter === s ? 'active' : ''}" onclick="UI.fee.filter='${s}';renderFees()">${s}${s === 'To charge' && toCharge.length ? ' · ' + toCharge.length : ''}</button>`).join('')}</div>
        <input class="input" style="width:200px" id="fcQ" placeholder="Search…" value="${esc(f.q)}"></div></div>
      <div class="tablewrap" style="margin-top:10px"><table style="min-width:900px"><thead><tr><th>Class</th><th>Client</th><th>Type</th><th>Membership</th><th>Amount</th><th>Status</th><th>Notes</th><th></th></tr></thead><tbody>
      ${rows.length ? rows.map(feeRow).join('') : `<tr><td colspan="8"><div class="empty">Nothing ${f.filter === 'All' ? 'logged' : 'marked "' + esc(f.filter.toLowerCase()) + '"'} yet.</div></td></tr>`}
      </tbody></table></div>
    </div>
  </div>`;

  const bind = (id, key) => { const el = $(id); if (el) el.oninput = el.onchange = () => { UI.fee.chk[key] = el.value; feeResult(); }; };
  bind('fcClient', 'client'); bind('fcClass', 'className'); bind('fcCDate', 'classDate'); bind('fcCTime', 'classTime');
  bind('fcXDate', 'cancelDate'); bind('fcXTime', 'cancelTime'); bind('fcMem', 'membership'); bind('fcNotes', 'notes');
  $('fcQ').oninput = e => { UI.fee.q = e.target.value; const p = e.target.selectionStart; renderFees(); $('fcQ').focus(); $('fcQ').setSelectionRange(p, p); };
  feeResult();
}

function feeResult() {
  const c = UI.fee.chk, v = feeVerdict(c), box = $('fcResult'); if (!box) return;
  if (v.kind === 'need') { box.innerHTML = `<div class="note-bg small muted" style="padding:12px 14px;border-radius:12px">${v.text}</div>`; return; }
  if (v.kind === 'ok') { box.innerHTML = `<div style="padding:14px 16px;border-radius:12px;background:var(--okSoft);color:var(--ok)">${I.check.replace('<svg', '<svg style="width:16px;vertical-align:-3px"')} ${v.text}</div>`; return; }
  const amt = money(v.amount);
  box.innerHTML = `<div style="padding:14px 16px;border-radius:12px;background:var(--badSoft);color:var(--bad)">
    <div>${v.text}</div>
    <div style="margin-top:6px;color:var(--ink)">${c.membership ? (amt ? `Charge <b>${esc(amt)}</b> to their <b>${esc(c.membership)}</b>.` : `No ${esc(v.type.toLowerCase())} amount is set for <b>${esc(c.membership)}</b> yet.`) : 'Pick their membership to see the amount.'}</div></div>
    <div class="row" style="margin-top:10px"><button class="btn primary" onclick="addFeeFromChecker()">${I.plus} Add to charge list</button><button class="btn" onclick="UI.fee.chk=null;renderFees()">Clear</button></div>`;
}
function feeChk(k, v) { UI.fee.chk[k] = v; renderFees(); }

async function addFeeFromChecker() {
  const c = UI.fee.chk, v = feeVerdict(c);
  if (v.kind !== 'charge') return;
  if (!c.client.trim()) { toast('Add the client name'); $('fcClient').focus(); return; }
  await Store.upsert('fees', {
    classDate: c.classDate, classTime: c.classTime, client: c.client.trim(), className: c.className.trim(), type: v.type,
    membership: c.membership, amount: v.amount || '', cancelledAt: c.what === 'cancel' ? c.cancelDate + ' ' + c.cancelTime : '',
    minutesBefore: v.mins !== undefined ? Math.round(v.mins) : '', status: 'To charge', notes: c.notes, chargedOn: '', createdAt: new Date().toISOString(),
  });
  toast(v.type + ' added to the charge list');
  UI.fee.chk = null; UI.fee.filter = 'To charge'; renderFees();
}

function feeRow(x) {
  const pill = x.status === 'Charged' ? 'ok' : x.status === 'Waived' ? '' : 'bad';
  return `<tr>
    <td><b>${esc(shortDate(x.classDate))}</b> ${esc(ampm(x.classTime))}<div class="small muted">${esc(x.className || '')}</div></td>
    <td><b>${esc(x.client)}</b>${x.cancelledAt ? `<div class="small muted">Cancelled ${esc(dmy(String(x.cancelledAt).slice(0, 10)))} ${esc(ampm(String(x.cancelledAt).slice(11, 16)))}${x.minutesBefore !== '' && x.minutesBefore !== undefined ? ' · ' + esc(mins2txt(x.minutesBefore)) + (Number(x.minutesBefore) < 0 ? ' late' : ' before') : ''}</div>` : ''}</td>
    <td><span class="pill ${x.type === 'No-show' ? 'maroon' : 'tan'}">${esc(x.type)}</span></td>
    <td>${esc(x.membership || '–')}</td>
    <td><b>${esc(money(x.amount) || '–')}</b></td>
    <td><span class="pill ${pill}">${esc(x.status)}</span>${x.chargedOn ? `<div class="small muted">${esc(shortDate(x.chargedOn))}</div>` : ''}</td>
    <td class="small" style="max-width:220px">${linkify(x.notes || '')}</td>
    <td class="nowrap" style="text-align:right">
      ${x.status !== 'Charged' ? `<button class="btn sm primary" onclick="setFeeStatus('${jsq(x.id)}','Charged')">${I.check} Charged</button>` : ''}
      <button class="btn sm" title="Copy a message for the client" onclick="copyFeeMsg('${jsq(x.id)}',this)">${I.copy} Message</button>
      ${x.status === 'To charge' ? `<button class="btn sm" onclick="setFeeStatus('${jsq(x.id)}','Waived')">Waive</button>` : `<button class="btn sm" onclick="setFeeStatus('${jsq(x.id)}','To charge')">Undo</button>`}
      <button class="icon" title="Edit" onclick="openFeeModal('${jsq(x.id)}')">${I.edit}</button>
      <button class="icon" title="Delete" onclick="deleteFee('${jsq(x.id)}')">${I.trash}</button></td></tr>`;
}

async function setFeeStatus(id, status) {
  const x = DB.fees.find(r => r.id === id); if (!x) return;
  let notes = x.notes || '';
  if (status === 'Waived') {
    const why = await askText('Waive this fee?', 'Why is it waived? This is saved in the notes.', 'e.g. First offence, medical reason, manager approved');
    if (why === null) return;
    notes = (notes ? notes + '\n' : '') + 'Waived: ' + (why || 'no reason given');
  }
  await Store.upsert('fees', Object.assign({}, x, { status, notes, chargedOn: status === 'Charged' ? today() : '' }));
  toast(status === 'To charge' ? 'Moved back to "To charge"' : 'Marked ' + status.toLowerCase()); renderFees();
}
function askText(title, text, ph) {
  return new Promise(res => {
    openModal(`${modalHead(title)}<p class="muted">${esc(text)}</p><input class="input" id="askT" placeholder="${esc(ph || '')}">
      <div class="row" style="justify-content:flex-end;margin-top:18px"><button class="btn" id="askNo">Cancel</button><button class="btn primary" id="askYes">OK</button></div>`);
    $('askNo').onclick = () => { closeModal(); res(null); };
    $('askYes').onclick = () => { const v = $('askT').value.trim(); closeModal(); res(v); };
    setTimeout(() => $('askT') && $('askT').focus(), 30);
  });
}
async function deleteFee(id) {
  const x = DB.fees.find(r => r.id === id); if (!x) return;
  if (!(await confirmBox('Delete this entry?', `${x.type} for ${x.client} on ${shortDate(x.classDate)} will be removed.`))) return;
  await Store.remove('fees', id); renderFees();
}

function feeMsgText(x) {
  const tpl = (cfg.feeMsgs && cfg.feeMsgs[x.type]) || FEE_MSG[x.type] || FEE_MSG['Late cancel'];
  const vals = { 'Client': String(x.client || '').split(' ')[0], 'Class': x.className || 'class', 'Class date': x.classDate ? parseYmd(x.classDate).toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long' }) : '', 'Class time': ampm(x.classTime), 'Amount': money(x.amount) || '{Amount}', 'Membership': x.membership ? x.membership + ' membership' : 'membership', 'Hours': String(feeHours()) };
  return tpl.replace(/\{([^{}]{1,30})\}/g, (m, k) => vals[k.trim()] !== undefined ? vals[k.trim()] : m);
}
function copyFeeMsg(id, btn) { const x = DB.fees.find(r => r.id === id); if (x) copyText(feeMsgText(x), 'Message', btn); }

function openFeeModal(id) {
  const x = DB.fees.find(r => r.id === id) || { classDate: today(), status: 'To charge', type: 'Late cancel' };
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

function exportFeesCsv() {
  const cols = ['classDate', 'classTime', 'client', 'className', 'type', 'membership', 'amount', 'status', 'chargedOn', 'cancelledAt', 'minutesBefore', 'notes'];
  const q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  const csv = [cols.join(','), ...DB.fees.map(r => cols.map(c => q(r[c])).join(','))].join('\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'kwc-fees-' + today() + '.csv'; a.click();
}
