/* ================= IMPORTS · Excel / CSV from Mindbody =================
   Adds file imports to the existing pages:
   • Attendance: import the bookings / missing sign-ins export. Rows with no
     sign-in become "Needs check" (missing sign-in) for the instructor chase.
   • Fees: import the cancellation report and the no-show / late-cancel list.
     They are merged into a FINAL LIST: late cancel inside the notice window
     or no-show = charge; cancelled with enough notice = no fee; anything that
     can't be confirmed = check. Charge rows go to the charge list in one click.
   Loaded after fees.js and attendance.js, before app.js. */

const IMP_KEY = 'kwc_feeimport';
const normName = s => String(s || '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
const stripTags = s => String(s || '').replace(/<[^>]+>/g, '');

/* ---------- Excel / CSV reading ---------- */
function loadXlsx() {
  if (window.XLSX) return Promise.resolve();
  return new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
    s.onload = res; s.onerror = () => rej(new Error('Could not load the Excel reader. Check your internet, or save the file as CSV.'));
    document.head.appendChild(s);
  });
}
/* Mindbody's ".xls" downloads are really HTML tables (often with missing <tr> tags).
   The browser's own HTML reader repairs those, so use it instead of the Excel reader. */
function htmlRows(text) {
  const doc = new DOMParser().parseFromString(text, 'text/html');
  return [...doc.querySelectorAll('tr')].map(tr => [...tr.cells].map(td => td.textContent.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim()));
}
async function readSheet(file) {
  const buf = await file.arrayBuffer();
  const head = new TextDecoder().decode(buf.slice(0, 4000));
  let rows;
  if (/<table|<html|<!doctype/i.test(head)) rows = htmlRows(new TextDecoder().decode(buf));
  else {
    await loadXlsx();
    const wb = XLSX.read(buf, { type: 'array', raw: true, cellDates: false });
    rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: '' });
  }
  rows = rows.map(r => r.map(c => typeof c === 'string' ? c.trim() : c)).filter(r => r.some(c => c !== '' && c != null));
  if (!rows.length) return { headers: [], rows: [] };
  // header row = the row in the first 20 that looks most like column names (Mindbody adds title rows on top)
  const KEY = /client|name|date|time|class|status|cancel|pricing|email|visit|service|type|membership|staff|signed/i;
  let hi = 0, best = -1;
  rows.slice(0, 20).forEach((r, i) => { const n = r.filter(c => typeof c === 'string' && c.length < 40 && KEY.test(c)).length; if (n > best) { best = n; hi = i; } });
  return { headers: rows[hi].map((h, i) => String(h || '').trim() || 'Column ' + (i + 1)), rows: rows.slice(hi + 1) };
}

/* ---------- dates: returns { d:'YYYY-MM-DD', t:'HH:mm' } in studio wall time ---------- */
const MON3 = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
function parseDT(v, order) {
  const out = { d: '', t: '' };
  if (v === '' || v == null) return out;
  if (typeof v === 'number') {                                  // Excel serial number
    if (v >= 1) { const dt = new Date(Math.round((v - 25569) * 864e5)); out.d = dt.getUTCFullYear() + '-' + pad2(dt.getUTCMonth() + 1) + '-' + pad2(dt.getUTCDate()); }
    if (v % 1) { const m = Math.round((v % 1) * 1440) % 1440; out.t = pad2(Math.floor(m / 60)) + ':' + pad2(m % 60); }
    return out;
  }
  let s = String(v).trim(), tm, h = null, mi = 0, ap = '';
  if ((tm = s.match(/(\d{1,2}):(\d{2})(?::\d{2})?\s*([ap])\.?\s*m?\.?/i))) { h = +tm[1]; mi = +tm[2]; ap = tm[3]; }
  else if ((tm = s.match(/(\d{1,2}):(\d{2})(?::\d{2})?/))) { h = +tm[1]; mi = +tm[2]; }
  else if ((tm = s.match(/\b(\d{1,2})\s*([ap])\.?m\.?(?![a-z])/i))) { h = +tm[1]; ap = tm[2]; }
  if (h !== null) {
    ap = ap.toLowerCase(); if (ap === 'p' && h < 12) h += 12; if (ap === 'a' && h === 12) h = 0;
    if (h < 24 && mi < 60) out.t = pad2(h) + ':' + pad2(mi);
    s = s.replace(tm[0], ' ');
  }
  let m;
  if ((m = s.match(/(\d{4})-(\d{1,2})-(\d{1,2})/))) out.d = m[1] + '-' + pad2(+m[2]) + '-' + pad2(+m[3]);
  else if ((m = s.match(/(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})/))) {
    const a = +m[1], b = +m[2]; let y = +m[3]; if (y < 100) y += 2000;
    const dmy = order === 'dmy' ? true : order === 'mdy' ? false : a > 12 ? true : b > 12 ? false : true;   // Australia first
    out.d = y + '-' + pad2(dmy ? b : a) + '-' + pad2(dmy ? a : b);
  } else if ((m = s.match(/(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]{3,9})\.?,?\s+(\d{4})/i)) && MON3[m[2].slice(0, 3).toLowerCase()]) {
    out.d = m[3] + '-' + pad2(MON3[m[2].slice(0, 3).toLowerCase()]) + '-' + pad2(+m[1]);
  } else if ((m = s.match(/([a-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})/i)) && MON3[m[1].slice(0, 3).toLowerCase()]) {
    out.d = m[3] + '-' + pad2(MON3[m[1].slice(0, 3).toLowerCase()]) + '-' + pad2(+m[2]);
  }
  return out;
}

/* =========================================================
   1. ATTENDANCE · import bookings / missing sign-ins file
   Converts the file to a table and hands it to the existing
   "Paste bookings" screen, which already finds the columns.
   ========================================================= */
async function attImportFile(input) {
  const file = input.files[0]; input.value = ''; if (!file) return;
  toast('Reading ' + file.name + '…');
  let sh; try { sh = await readSheet(file); } catch (e) { return toast(e.message); }
  if (!sh.rows.length) return toast('No rows found in ' + file.name);
  const isDate = h => /date/i.test(h), isTime = h => /time|start/i.test(h) && !/date/i.test(h);
  const cell = (v, h) => {
    if (typeof v === 'number' && (isDate(h) || isTime(h))) { const p = parseDT(v); return isTime(h) ? p.t : p.d + (p.t && !isDate(h) ? ' ' + p.t : ''); }
    if (typeof v === 'string' && isDate(h)) { const p = parseDT(v); return p.d || v; }
    return String(v ?? '').replace(/[\t\r\n]+/g, ' ');
  };
  const text = [sh.headers.join('\t'), ...sh.rows.map(r => sh.headers.map((h, i) => cell(r[i], h)).join('\t'))].join('\n');
  openAttPaste();
  const firstDate = sh.rows.map(r => sh.headers.map((h, i) => isDate(h) ? parseDT(r[i]).d : '').find(Boolean)).find(Boolean);
  if (firstDate) $('apDate').value = firstDate;
  $('apText').value = text; $('apText').oninput();
  toast(file.name + ': check the preview, then Add bookings');
}

const _renderAttendance = renderAttendance;
renderAttendance = function () {
  _renderAttendance();
  const d = attState().date;
  const pasteBtn = [...document.querySelectorAll('#main .hero button')].find(b => /Paste bookings/.test(b.textContent));
  if (pasteBtn) pasteBtn.insertAdjacentHTML('beforebegin', `<label class="btn tan" title="Excel or CSV from Mindbody">${I.up || I.down2} Import Excel / CSV<input type="file" class="hide" accept=".xlsx,.xls,.csv" onchange="attImportFile(this)"></label>`);
  // missing sign-ins left on other days
  const older = DB.attendance.filter(a => a.status === 'Needs check' && a.date !== d);
  if (older.length) {
    const days = [...new Set(older.map(a => a.date))].sort().reverse();
    const hero = document.querySelector('#main .hero');
    hero && hero.insertAdjacentHTML('afterend', `<div class="banner">${I.info.replace('<svg', '<svg style="width:18px;flex:none"')}<div style="flex:1"><b>${older.length} missing sign-in${older.length === 1 ? '' : 's'} on other days</b> still need checking: ${days.slice(0, 6).map(x => `<a href="#" onclick="attState().date='${x}';attState().filter='Needs check';renderAttendance();return false">${esc(shortDate(x))} (${older.filter(a => a.date === x).length})</a>`).join(', ')}${days.length > 6 ? '…' : ''}</div></div>`);
  }
};

/* =========================================================
   2. FEES · import cancellation report + no-show / late-cancel list
   ========================================================= */
const IMPF = [
  ['client', 'Client name', true], ['lastName', 'Last name (if separate)'], ['email', 'Email'], ['className', 'Class / service'],
  ['classDate', 'Class date', true], ['classTime', 'Class time (if separate)'], ['cancelDate', 'Cancelled on (date, or date + time)'],
  ['cancelTime', 'Cancel time (if separate)'], ['cancelledBy', 'Cancelled by'], ['status', 'Status / method (No show, late, early…)'], ['membership', 'Pricing option / membership'],
];
const IMP_PAT = {
  email: [/e-?mail/i],
  cancelDate: [/cancel.*date|date.*cancel/i, /cancel(l)?ed\s*(on|at)?$|cancel(l)?ation\s*(date|time|on|at)?$/i, /cancel.*time/i],
  cancelTime: [/cancel.*time/i],
  classDate: [/(class|visit|service|session|appointment|appt|booking|start)\s*date/i, /^date$/i, /date/i],
  classTime: [/(class|visit|service|session|start|appointment)\s*time/i, /^time$/i, /time/i],
  lastName: [/last\s*name|surname/i],
  client: [/client\s*name|^client$|customer|member\s*name/i, /^name$|full\s*name|^client/i, /first\s*name/i],
  className: [/class\s*name|^class$|service\s*(name|category)?|session|description/i, /visit\s*type|^class/i],
  status: [/status|attendance|late\s*cancel|no\s*show/i, /^type$|visit\s*type|reason/i],
  membership: [/pricing|series|membership|contract|package|payment|pass/i],
};
/* Known Mindbody layouts, matched by their column names */
const PRESETS = [
  { name: 'Mindbody Cancellations report', test: h => h.includes('cancel date/time') && h.includes('method'),
    cols: { cancelDate: 'cancel date/time', cancelledBy: 'cancelled by', classDate: 'date', classTime: 'time', className: 'type', teacher: 'teacher', client: 'client', status: 'method' } },
];
function detectCols(headers) {
  const low = headers.map(h => String(h).trim().toLowerCase());
  const p = PRESETS.find(x => x.test(low));
  if (p) { const map = {}; Object.entries(p.cols).forEach(([k, h]) => { const i = low.indexOf(h); if (i >= 0) map[k] = i; }); map._preset = p.name; return map; }
  const used = new Set(), map = {};
  ['email', 'cancelDate', 'cancelTime', 'classDate', 'classTime', 'lastName', 'client', 'className', 'status', 'membership'].forEach(f => {
    for (const re of IMP_PAT[f]) {
      const i = headers.findIndex((h, j) => !used.has(j) && re.test(h)
        && !(['client', 'className', 'lastName'].includes(f) && /staff|teacher|instructor|trainer|location|room/i.test(h))
        && !(['classDate', 'classTime'].includes(f) && /cancel/i.test(h)));
      if (i >= 0) { map[f] = i; used.add(i); break; }
    }
  });
  return map;
}
const impState = () => { UI.imp = UI.imp || Object.assign({ rows: [], day: '', filter: 'All' }, recall(IMP_KEY) || {}); return UI.imp; };
const impSave = () => { const s = impState(); store(IMP_KEY, { rows: s.rows }); };

let IMPJOB = null;
async function feeImportFile(source, input) {
  const file = input.files[0]; input.value = ''; if (!file) return;
  toast('Reading ' + file.name + '…');
  let sh; try { sh = await readSheet(file); } catch (e) { return toast(e.message); }
  if (!sh.rows.length) return toast('No rows found in ' + file.name);
  const saved = (recall('kwc_maps') || {})[sh.headers.join('|').toLowerCase()];
  IMPJOB = { source, file: file.name, sh, map: saved ? saved.map : detectCols(sh.headers), order: saved ? saved.order : 'auto', def: saved ? saved.def : (source === 'cancel' ? 'Cancelled' : '') };
  const opts = sel => '<option value="">(none)</option>' + sh.headers.map((h, i) => `<option value="${i}" ${sel === i ? 'selected' : ''}>${esc(h)}</option>`).join('');
  openModal(`${modalHead('Check the columns')}
    <div class="small muted" style="margin-top:6px"><b>${esc(file.name)}</b> · ${sh.rows.length} rows.${IMPJOB.map._preset ? ' Recognised as the <b>' + esc(IMPJOB.map._preset) + '</b>.' : ''} Columns were matched automatically. Fix any that are wrong; this layout is remembered next time.</div>
    <div class="f2">${IMPF.map(([k, l, req]) => `<div class="field"><label>${esc(l)}${req ? ' *' : ''}</label><select class="input" data-imp="${k}">${opts(IMPJOB.map[k])}</select></div>`).join('')}</div>
    <div class="f2">
      <div class="field"><label>Dates in this file are</label><select class="input" id="impOrder">${[['auto', 'Work it out (Australian first)'], ['dmy', 'Day/Month (Australia)'], ['mdy', 'Month/Day (US)']].map(([v, l]) => `<option value="${v}" ${IMPJOB.order === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <div class="field"><label>If the status is blank, treat as</label><select class="input" id="impDef">${['', 'No Show', 'Late Cancel', 'Cancelled'].map(v => `<option value="${v}" ${IMPJOB.def === v ? 'selected' : ''}>${v || '(leave blank)'}</option>`).join('')}</select></div>
    </div>
    <div class="tablewrap" style="margin-top:14px"><table style="font-size:12px;min-width:560px"><tr>${sh.headers.map(h => `<th>${esc(h)}</th>`).join('')}</tr>${sh.rows.slice(0, 4).map(r => `<tr>${sh.headers.map((_, i) => `<td>${esc(r[i])}</td>`).join('')}</tr>`).join('')}</table></div>
    ${modalFoot('feeImportFinish()', 'Import ' + sh.rows.length + ' rows')}`, 860);
}
function feeImportFinish() {
  const J = IMPJOB, s = impState();
  document.querySelectorAll('[data-imp]').forEach(el => { J.map[el.dataset.imp] = el.value === '' ? undefined : +el.value; });
  J.order = $('impOrder').value; J.def = $('impDef').value;
  if (J.map.client === undefined || J.map.classDate === undefined) return toast('Pick the client name and class date columns');
  const maps = recall('kwc_maps') || {}; maps[J.sh.headers.join('|').toLowerCase()] = { map: J.map, order: J.order, def: J.def }; store('kwc_maps', maps);
  const c = (r, k) => J.map[k] === undefined ? '' : r[J.map[k]];
  let added = 0, merged = 0;
  const key = r => normName(r.client) + '|' + r.classDate + '|' + (r.classTime || normName(r.className));
  J.sh.rows.forEach(r => {
    let client = String(c(r, 'client') || '').trim(); const last = String(c(r, 'lastName') || '').trim();
    if (last && !client.toLowerCase().includes(last.toLowerCase())) client = (client + ' ' + last).trim();
    if (client.includes(',') && !last) client = client.split(',').map(x => x.trim()).filter(Boolean).reverse().join(' ');   // "Smith, Jane"
    if (!client || /^(grand\s*)?total/i.test(client)) return;
    const cd = parseDT(c(r, 'classDate'), J.order); if (!cd.d) return;
    const ct = J.map.classTime !== undefined ? parseDT(c(r, 'classTime'), J.order).t : '';
    const xd = parseDT(c(r, 'cancelDate'), J.order), xt = J.map.cancelTime !== undefined ? parseDT(c(r, 'cancelTime'), J.order).t : '';
    const row = { client, email: String(c(r, 'email') || '').trim(), className: String(c(r, 'className') || '').trim(), classDate: cd.d, classTime: ct || cd.t,
      cancelDate: xd.d, cancelTime: xt || xd.t, cancelledBy: String(c(r, 'cancelledBy') || '').trim(), status: String(c(r, 'status') || '').trim() || J.def, membership: String(c(r, 'membership') || '').trim(), source: J.source };
    const ex = s.rows.find(x => key(x) === key(row))
      || (!row.classTime && s.rows.find(x => normName(x.client) === normName(row.client) && x.classDate === row.classDate))
      || (row.classTime && s.rows.find(x => normName(x.client) === normName(row.client) && x.classDate === row.classDate && !x.classTime));
    if (ex) {
      ['email', 'className', 'classTime', 'cancelDate', 'cancelTime', 'cancelledBy', 'membership'].forEach(f => { if (!ex[f] && row[f]) ex[f] = row[f]; });
      const rank = v => /no.?show|absent/i.test(v) ? 3 : /late/i.test(v) ? 2 : /cancel/i.test(v) ? 1 : 0;
      if (rank(row.status) > rank(ex.status)) ex.status = row.status;
      if (!String(ex.source).includes(row.source)) ex.source += '+' + row.source;
      merged++;
    } else { s.rows.push(Object.assign({ id: uid(), override: '' }, row)); added++; }
  });
  impSave(); closeModal();
  const days = [...new Set(s.rows.map(r => r.classDate))].sort();
  s.day = days[days.length - 1] || '';
  toast(`${J.file}: ${added} new, ${merged} merged`); renderFees();
}

/* ---------- the decision for one row ---------- */
function finalFor(r) {
  const same = x => normName(x.client) === normName(r.client);
  const timeOk = t => !t || !r.classTime || t === r.classTime;
  const onList = DB.fees.find(f => same(f) && f.classDate === r.classDate && timeOk(f.classTime));
  if (onList) return { kind: 'done', why: 'Already on the charge list (' + onList.status + ')' };
  if (r.override === 'skip') return { kind: 'nofee', why: 'Set to no fee by you' };
  const att = DB.attendance.find(a => same(a) && a.date === r.classDate && timeOk(a.classTime));
  if (att && att.status === 'Signed in') return { kind: 'nofee', why: 'Signed in on the attendance check, so they were in class' };
  if (att && att.status === 'Excused') return { kind: 'nofee', why: 'Excused on the attendance check' };
  const st = String(r.status || '').toLowerCase(), noshow = /no.?show|absent|missed|did not attend/.test(st);
  const hasCx = r.cancelDate && r.cancelTime;
  let v = null, check = '';
  if (!r.classTime) check = 'No class time in the files, so the 2-hour window can\'t be checked';
  else if (noshow) v = feeVerdict({ classDate: r.classDate, classTime: r.classTime, what: 'noshow', membership: r.membership });
  else if (hasCx) v = feeVerdict({ classDate: r.classDate, classTime: r.classTime, what: 'cancel', cancelDate: r.cancelDate, cancelTime: r.cancelTime, membership: r.membership });
  else check = /late/.test(st) ? 'Marked late cancel, but there\'s no cancel time to check' : (st ? 'No cancel time for "' + r.status + '"' : 'No status or cancel time');
  if (v && v.kind === 'ok') return { kind: 'nofee', why: stripTags(v.text), mins: v.mins };
  if (v && v.kind === 'need') check = stripTags(v.text);
  if (noshow && hasCx && r.classTime) {
    const before = (new Date(r.classDate + 'T' + r.classTime) - new Date(r.cancelDate + 'T' + r.cancelTime)) / 60000;
    if (before >= feeHours() * 60) check = 'Marked no-show, but a cancellation ' + mins2txt(before) + ' before class is recorded. Check which is right';
  }
  if (noshow && att && att.status === 'Needs check') check = 'No-show, but it\'s a missing sign-in on the attendance check. Confirm they didn\'t come';
  const type = v && v.type ? v.type : (noshow ? 'No-show' : 'Late cancel');
  const rule = ruleFor(r.membership);
  const amount = rule ? (type === 'No-show' ? rule.noShowFee : rule.lateFee) : (r.fee || '');
  if (!check && v && v.kind === 'charge' && /^early/.test(st))
    check = stripTags(v.text) + ' But Mindbody marked it "early", so staff may have waived it. Confirm before charging';
  if (!check && v) {
    if (!r.membership) check = stripTags(v.text) + ' No membership in the files. Check it in Mindbody';
    else if (!rule && r.fee !== undefined && r.fee !== '' && !num(r.fee)) return { kind: 'nofee', why: stripTags(v.text) + ' Mindbody shows a $0 fee for this client', mins: v.mins };
    else if (!rule) check = stripTags(v.text) + ' "' + r.membership + '" isn\'t in your Memberships & fees list' + (money(r.fee) ? ' (Mindbody says ' + money(r.fee) + ')' : '');
    else if (!num(amount)) return { kind: 'nofee', why: 'No ' + type.toLowerCase() + ' fee for ' + rule.membership, mins: v.mins };
  }
  if (check && r.override !== 'charge') return { kind: 'check', why: check, type, amount, mins: v && v.mins };
  return { kind: 'charge', why: r.override === 'charge' && check ? 'Set to charge by you' : stripTags(v.text), type, amount, mins: v && v.mins, membership: rule ? rule.membership : r.membership };
}

/* ---------- final list card on the Fees page ---------- */
const _renderFees = renderFees;
renderFees = function () {
  _renderFees();
  const hero = document.querySelector('#main .hero'); if (!hero) return;
  hero.insertAdjacentHTML('afterend', importCard());
  const sel = $('impDay'); if (sel) sel.onchange = e => { impState().day = e.target.value; renderFees(); };
};
function importCard() {
  const s = impState();
  const days = [...new Set(s.rows.map(r => r.classDate))].sort().reverse();
  if (s.day !== 'all' && !days.includes(s.day)) s.day = days[0] || '';
  const rows = s.rows.filter(r => s.day === 'all' || r.classDate === s.day).map(r => Object.assign({ v: finalFor(r) }, r))
    .sort((a, b) => String(a.classTime).localeCompare(b.classTime) || a.client.localeCompare(b.client));
  const by = k => rows.filter(r => r.v.kind === k);
  const charge = by('charge'), nofee = by('nofee'), check = by('check'), done = by('done');
  const groups = [['charge', 'Charge', 'Cancelled less than ' + feeHours() + ' hours before, or no-show', charge], ['check', 'Check first', 'Can\'t be confirmed from the files', check],
    ['nofee', 'No fee', 'Cancelled ' + feeHours() + '+ hours before, signed in, or no fee for their membership', nofee], ['done', 'Already on the charge list', '', done]];
  const shown = s.filter === 'All' ? groups : groups.filter(g => g[0] === s.filter);
  const pill = k => k === 'charge' ? 'bad' : k === 'check' ? 'warn' : k === 'nofee' ? 'ok' : '';
  const table = list => `<div class="tablewrap"><table style="min-width:940px"><thead><tr><th>Class</th><th>Client</th><th>Cancelled</th><th>Membership</th><th>Result</th><th>Override</th><th></th></tr></thead><tbody>
    ${list.map(r => `<tr>
      <td style="white-space:nowrap"><b>${esc(ampm(r.classTime) || '—')}</b> ${esc(shortDate(r.classDate))}<div class="small muted">${esc(r.className || '')}</div></td>
      <td><b style="font-weight:600">${esc(r.client)}</b>${r.email ? `<div class="small muted">${esc(r.email)}</div>` : ''}</td>
      <td style="white-space:nowrap">${r.cancelDate ? esc(shortDate(r.cancelDate) + ' ' + (ampm(r.cancelTime) || '')) + (r.v.mins !== undefined && !isNaN(r.v.mins) ? `<div class="small muted">${r.v.mins < 0 ? mins2txt(r.v.mins) + ' after start' : mins2txt(r.v.mins) + ' before'}</div>` : '') + (r.cancelledBy && normName(r.cancelledBy) !== normName(r.client) ? `<div class="small muted">by ${esc(r.cancelledBy)}</div>` : '') : `<span class="small muted">${esc(r.status || '—')}</span>`}</td>
      <td class="small">${esc(r.membership || '—')}${r.pricing ? `<div class="muted">${esc(r.pricing)}</div>` : ''}${money(r.fee) ? `<div class="muted">Mindbody fee ${esc(money(r.fee))}</div>` : ''}</td>
      <td style="min-width:230px"><span class="pill ${pill(r.v.kind)}">${r.v.kind === 'charge' ? esc(r.v.type) + (money(r.v.amount) ? ' · ' + esc(money(r.v.amount)) : '') : r.v.kind === 'nofee' ? 'No fee' : r.v.kind === 'check' ? 'Check' : 'On list'}</span><div class="small muted" style="margin-top:4px">${esc(r.v.why)}</div></td>
      <td>${r.v.kind === 'done' ? '' : `<select class="input" style="padding:5px 8px;font-size:12.5px;width:auto" onchange="impSet('${jsq(r.id)}',this.value)"><option value="" ${!r.override ? 'selected' : ''}>Auto</option><option value="charge" ${r.override === 'charge' ? 'selected' : ''}>Charge</option><option value="skip" ${r.override === 'skip' ? 'selected' : ''}>No fee</option></select>`}</td>
      <td><button class="icon" title="Remove from this list" onclick="impDel('${jsq(r.id)}')">${I.trash}</button></td></tr>`).join('')}
    </tbody></table></div>`;
  return `<div class="card mb">
    <div class="row between"><div><h3>${I.down2} Import from Mindbody · final list</h3>
      <div class="small muted" style="margin-top:2px">Import the <b>Cancellations</b> report, plus a screenshot (or copied text) of Mindbody's <b>Late Cancel / No Show</b> screen. Rows for the same client and class are merged.</div></div>
      <div class="row" style="gap:6px">
        <label class="btn primary">${I.up || I.down2} Cancellation report<input type="file" class="hide" accept=".xlsx,.xls,.csv" onchange="feeImportFile('cancel',this)"></label>
        <button class="btn primary" onclick="openScreenImport()">${I.up || I.down2} Late Cancel / No Show screen</button>
        <label class="btn" title="Excel or CSV export of the no-show / late-cancel list">${I.up || I.down2} List file<input type="file" class="hide" accept=".xlsx,.xls,.csv" onchange="feeImportFile('list',this)"></label>
      </div></div>
    ${s.rows.length ? `
    <div class="row between" style="margin-top:14px">
      <div class="row" style="gap:8px"><select class="input" id="impDay" style="width:auto"><option value="all" ${s.day === 'all' ? 'selected' : ''}>All dates</option>${days.map(d => `<option value="${d}" ${s.day === d ? 'selected' : ''}>${esc(longDate(d))}</option>`).join('')}</select>
        <div class="chips">${[['All', 'All · ' + rows.length], ['charge', 'Charge · ' + charge.length], ['check', 'Check · ' + check.length], ['nofee', 'No fee · ' + nofee.length], ['done', 'On list · ' + done.length]].map(([k, l]) => `<button class="chip ${s.filter === k ? 'active' : ''}" onclick="impState().filter='${k}';renderFees()">${l}</button>`).join('')}</div></div>
      <div class="row" style="gap:6px">
        <button class="btn ${charge.length ? 'primary' : ''}" ${charge.length ? '' : 'disabled'} onclick="impSendCharge()">${I.move} Add ${charge.length || ''} to charge list</button>
        <button class="btn" onclick="impCopy(this)">${I.copy} Copy final list</button>
        <button class="btn danger" onclick="impClear()">${I.trash} Clear</button></div>
    </div>
    ${shown.map(([k, title, sub, list]) => list.length ? `<div class="group" style="padding-left:0">${esc(title)} · ${list.length}${sub ? ` <span class="muted" style="text-transform:none;letter-spacing:0;font-weight:500">· ${esc(sub)}</span>` : ''}</div>${table(list)}` : '').join('') || '<div class="empty" style="margin-top:12px">Nothing in this view.</div>'}
    <div class="small muted" style="margin-top:12px">Always open each client in Mindbody to confirm before charging. Amounts come from <a href="#" onclick="openFeeRules();return false">Memberships &amp; fees</a>.</div>`
    : '<div class="empty" style="margin-top:14px">No imports yet. Start with either file; import the other one to fill in the gaps.</div>'}
  </div>`;
}
function impSet(id, v) { const r = impState().rows.find(x => x.id === id); if (r) { r.override = v; impSave(); renderFees(); } }
function impDel(id) { const s = impState(); s.rows = s.rows.filter(x => x.id !== id); impSave(); renderFees(); }
async function impClear() {
  const s = impState(), n = s.rows.filter(r => s.day === 'all' || r.classDate === s.day).length;
  if (!await confirmBox('Clear ' + n + ' imported rows?', 'Only clears the import list' + (s.day !== 'all' ? ' for ' + longDate(s.day) : '') + '. The charge list is not changed.', 'Clear')) return;
  s.rows = s.rows.filter(r => !(s.day === 'all' || r.classDate === s.day)); impSave(); renderFees();
}
async function impSendCharge() {
  const s = impState();
  const list = s.rows.filter(r => s.day === 'all' || r.classDate === s.day).map(r => Object.assign({ v: finalFor(r) }, r)).filter(r => r.v.kind === 'charge');
  if (!list.length) return;
  if (!await confirmBox('Add ' + list.length + ' to the charge list?', list.map(r => '• ' + r.client + ' · ' + r.v.type + (money(r.v.amount) ? ' ' + money(r.v.amount) : ' (no amount set)')).join('\n'), 'Add to charge list')) return;
  const now = new Date().toISOString();
  await Store.upsertMany('fees', list.map(r => ({
    id: uid(), classDate: r.classDate, classTime: r.classTime, client: r.client, className: r.className, type: r.v.type,
    membership: r.v.membership || r.membership, amount: r.v.amount || '', status: 'To charge', chargedOn: '',
    cancelledAt: r.cancelDate ? (r.cancelDate + ' ' + (r.cancelTime || '')).trim() : '', minutesBefore: r.v.mins !== undefined && !isNaN(r.v.mins) ? Math.round(r.v.mins) : '',
    notes: 'Imported' + (r.email ? ' · ' + r.email : ''), attendanceId: '', createdAt: now,
  })));
  toast(list.length + ' added to the charge list'); renderFees();
}
function impCopy(btn) {
  const s = impState();
  const rows = s.rows.filter(r => s.day === 'all' || r.classDate === s.day).map(r => Object.assign({ v: finalFor(r) }, r));
  const line = (r, i) => `${i + 1}. ${r.client} · ${ampm(r.classTime) || ''} ${r.className || ''} ${shortDate(r.classDate)} · ${r.v.why}${r.v.kind === 'charge' && money(r.v.amount) ? ' · ' + money(r.v.amount) : ''}`.replace(/\s+/g, ' ');
  const sec = (t, k) => { const l = rows.filter(r => r.v.kind === k); return l.length ? `${t} (${l.length})\n${l.map(line).join('\n')}\n\n` : ''; };
  const total = rows.filter(r => r.v.kind === 'charge').reduce((a, r) => a + num(r.v.amount), 0);
  copyText(`Late cancel / no-show final list${s.day !== 'all' ? ' · ' + longDate(s.day) : ''}\n\n` + sec('✅ CHARGE', 'charge') + sec('⚠️ CHECK FIRST', 'check') + sec('➖ NO FEE', 'nofee') + `Total to charge: ${money(total) || '$0'}`, 'Final list', btn);
}

/* =========================================================
   3. FEES · Mindbody "Late Cancel / No Show" screen
   From a screenshot (read on this device with OCR) or from
   text copied off the screen. Columns: Name · Date and time ·
   Pricing option · Membership · Cancellation time · Instances ·
   Exemptions · Fees · Tax · Fee type.
   ========================================================= */
function loadTess() {
  if (window.Tesseract) return Promise.resolve();
  return new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
    s.onload = res; s.onerror = () => rej(new Error('Could not load the screenshot reader. Check your internet, or copy and paste the table text instead.'));
    document.head.appendChild(s);
  });
}
/* enlarge + greyscale: small screen text reads far better at 2-3x */
async function prepImage(blob) {
  const img = await createImageBitmap(blob);
  const k = Math.min(3, Math.max(2, 2400 / img.width));
  const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.filter = 'grayscale(1) contrast(1.15)'; g.drawImage(img, 0, 0, c.width, c.height);
  return c;
}
function parseScreen(text) {
  const t = String(text || '').replace(/…/g, '...').replace(/\|\s*/g, '| ').replace(/\s+/g, ' ');
  // Name (words start with a capital and contain lowercase, so header words like "FEE TYPE" are skipped)
  // · class date/time · pricing + membership · cancel date/time · instances · exemptions · fee · tax · fee type
  const re = /((?:[A-Z][a-z'’][A-Za-z'’-]*|[A-Z]'[A-Z][A-Za-z-]*)(?:\s+(?:[A-Z][a-z'’][A-Za-z'’-]*|[A-Z]'[A-Z][A-Za-z-]*|van|de|da|del|von|le|la|di)){0,3})\s+(\d{1,2})\s*\/\s*(\d{1,2})\s*\/\s*(\d{4}),?\s+(\d{1,2})[:.](\d{2})\s*([aApP])\.?\s*[mM]\s+(.*?)\s+(\d{1,2})\s*\/\s*(\d{1,2})\s*\/\s*(\d{4}),?\s+(\d{1,2})[:.](\d{2})\s*([aApP])\.?\s*[mM]\s+(\d+)\s+\[?(\d+)\]?\s+\$?\s*([\d.,]+)\s+\S*\s+(?:\S{1,4}\s+)?([Ll]ate\s*[Cc]ancel|[Nn]o[\s\-–]*[Ss]how)/g;
  const ymd = (d, m, y) => y + '-' + pad2(+m) + '-' + pad2(+d);
  const hm = (h, m, ap) => { h = +h; ap = ap.toLowerCase(); if (ap === 'p' && h < 12) h += 12; if (ap === 'a' && h === 12) h = 0; return pad2(h) + ':' + m; };
  const out = []; let m;
  while ((m = re.exec(t))) {
    const mid = m[8].trim();
    let pricing = '', membership = mid;
    const cut = mid.search(/\.\.\.|—|\s-\s/);
    if (cut >= 0) { pricing = mid.slice(0, cut).replace(/[—-]\s*$/, '').trim(); membership = mid.slice(cut).replace(/^(\.\.\.|—|\s-\s)\s*/, '').trim(); }
    let fee = m[17].replace(/,/g, ''); if (/^\d{3,4}$/.test(fee) && !fee.includes('.')) fee = (+fee / 100).toFixed(2);   // OCR "1000" → 10.00
    out.push({ client: m[1].trim().replace(/^(name|tax|fee type)\s+/i, ''), classDate: ymd(m[2], m[3], m[4]), classTime: hm(m[5], m[6], m[7]), pricing, membership,
      cancelDate: ymd(m[9], m[10], m[11]), cancelTime: hm(m[12], m[13], m[14]), instances: m[15], exemptions: m[16], fee,
      status: /late/i.test(m[18]) ? 'Late Cancel' : 'No Show' });
  }
  return out;
}
let SCR = [];
function openScreenImport() {
  SCR = [];
  openModal(`${modalHead('Late Cancel / No Show screen')}
    <div class="small muted" style="margin-top:6px">In Mindbody open <b>Settings → Clients → No Show / Late Cancel Fees</b>, search, then either:</div>
    <div class="grid g2" style="margin-top:12px">
      <div class="card" style="box-shadow:none"><b>Screenshot</b><div class="small muted" style="margin:4px 0 10px">Take a screenshot of the Member Details table (Windows: Win + Shift + S), then press <b>Ctrl + V</b> here, or choose the image file.</div>
        <label class="btn primary block">${I.up || I.down2} Choose screenshot<input type="file" class="hide" accept="image/*" onchange="scrImage(this.files[0]);this.value=''"></label></div>
      <div class="card" style="box-shadow:none"><b>Copied text</b><div class="small muted" style="margin:4px 0 10px">Or select the rows in Mindbody, copy them, and paste the text here.</div>
        <textarea class="input" id="scrText" rows="4" placeholder="Paste the table text…"></textarea></div>
    </div>
    <div id="scrMsg" class="small muted" style="margin-top:12px"></div>
    <div id="scrPrev"></div>
    <div class="small muted" style="margin-top:8px">Several screens? Add each one before importing. Rows already in the list are merged.</div>
    ${modalFoot('scrFinish()', 'Import rows')}`, 980);
  $('scrText').oninput = e => { const rows = parseScreen(e.target.value); scrAdd(rows, rows.length ? '' : 'No rows found yet in the pasted text.'); };
  const box = document.querySelector('#modal .box');
  box.addEventListener('paste', e => { const it = [...(e.clipboardData || {}).items || []].find(x => x.type.startsWith('image/')); if (it) { e.preventDefault(); scrImage(it.getAsFile()); } });
  setTimeout(() => box.focus && box.setAttribute('tabindex', '-1'), 0);
}
async function scrImage(file) {
  if (!file) return;
  const msg = $('scrMsg');
  try {
    msg.textContent = 'Loading the screenshot reader…'; await loadTess();
    msg.textContent = 'Reading the screenshot… 0%';
    const canvas = await prepImage(file);
    const { data } = await Tesseract.recognize(canvas, 'eng', { logger: m => { if (m.status === 'recognizing text' && $('scrMsg')) $('scrMsg').textContent = 'Reading the screenshot… ' + Math.round(m.progress * 100) + '%'; } });
    const rows = parseScreen(data.text);
    scrAdd(rows, rows.length ? '' : 'Couldn\'t find any rows in that image. Make sure the whole table row is in the screenshot, from Name to Fee type.');
  } catch (e) { msg.textContent = e.message || String(e); }
}
function scrAdd(rows, note) {
  const k = r => normName(r.client) + '|' + r.classDate + '|' + r.classTime;
  rows.forEach(r => { if (!SCR.some(x => k(x) === k(r))) SCR.push(r); });
  if ($('scrMsg')) $('scrMsg').innerHTML = note ? esc(note) : `<b>${SCR.length}</b> row${SCR.length === 1 ? '' : 's'} ready. Check them against Mindbody and fix anything the reader got wrong.`;
  const f = (i, key, w, type) => `<input class="input" style="padding:5px 7px;font-size:12.5px;${w ? 'width:' + w + 'px' : ''}" ${type ? 'type="' + type + '"' : ''} value="${esc(SCR[i][key])}" onchange="SCR[${i}].${key}=this.value">`;
  $('scrPrev').innerHTML = SCR.length ? `<div class="tablewrap" style="margin-top:8px"><table style="min-width:1100px;font-size:12.5px"><tr><th>Name</th><th>Class date</th><th>Time</th><th>Pricing option</th><th>Membership</th><th>Cancelled</th><th>At</th><th>Fee</th><th>Type</th><th></th></tr>
    ${SCR.map((r, i) => `<tr><td>${f(i, 'client', 150)}</td><td>${f(i, 'classDate', 140, 'date')}</td><td>${f(i, 'classTime', 105, 'time')}</td><td>${f(i, 'pricing', 150)}</td><td>${f(i, 'membership', 160)}</td><td>${f(i, 'cancelDate', 140, 'date')}</td><td>${f(i, 'cancelTime', 105, 'time')}</td><td>${f(i, 'fee', 62)}</td>
      <td><select class="input" style="padding:5px 7px;font-size:12.5px;width:auto" onchange="SCR[${i}].status=this.value">${['Late Cancel', 'No Show'].map(s => `<option ${r.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select></td>
      <td><button class="icon" onclick="SCR.splice(${i},1);scrAdd([], '')">${I.x}</button></td></tr>`).join('')}</table></div>` : '';
}
function scrFinish() {
  if (!SCR.length) return toast('Add a screenshot or paste the table first');
  const s = impState(); let added = 0, merged = 0;
  SCR.forEach(r => {
    const same = x => normName(x.client) === normName(r.client) && x.classDate === r.classDate && (!x.classTime || x.classTime === r.classTime);
    const ex = s.rows.find(same);
    if (ex) {
      Object.assign(ex, { classTime: ex.classTime || r.classTime, membership: r.membership || ex.membership, pricing: r.pricing || ex.pricing, fee: r.fee, status: r.status, cancelDate: ex.cancelDate || r.cancelDate, cancelTime: ex.cancelTime || r.cancelTime });
      if (!String(ex.source).includes('screen')) ex.source += '+screen';
      merged++;
    } else { s.rows.push(Object.assign({ id: uid(), override: '', className: '', email: '', cancelledBy: '', source: 'screen' }, r)); added++; }
  });
  impSave(); closeModal();
  const days = [...new Set(SCR.map(r => r.classDate))].sort(); s.day = days.length === 1 ? days[0] : 'all';
  toast(`Late Cancel / No Show screen: ${added} new, ${merged} merged`); renderFees();
}
