/* ================= IMPORTS · Excel / CSV from Mindbody =================
   Adds file imports to the existing pages:
   • Attendance: import the bookings / missing sign-ins export. Rows with no
     sign-in become "Needs check" (missing sign-in) for the instructor chase.
   • Shared readers used by the Fees page: Excel/HTML-.xls reader and the
     screenshot reader for Mindbody's No Show / Late Cancel Fees list.
   Loaded after fees.js and attendance.js, before app.js. */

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
  if (attState().tab === 'report') return;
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
