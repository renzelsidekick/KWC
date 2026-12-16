/**
 * KWC Hub · Google Sheet backend (Apps Script)
 * ------------------------------------------------------------
 * The website on GitHub Pages talks to this script. Your data
 * stays in YOUR Google Sheet, not on GitHub.
 *
 * Setup (full steps in README.md):
 *  1. Create a new Google Sheet → Extensions → Apps Script.
 *  2. Paste this whole file into Code.gs and save.
 *  3. Project Settings (cog) → Script properties → Add:
 *        APP_PIN = a long passphrase only you know
 *  4. Deploy → New deployment → Web app
 *        Execute as: Me    ·    Who has access: Anyone
 *  5. Copy the /exec URL into KWC Hub → Settings.
 *
 * Optional, for sharing the red flag report:
 *   REDFLAG_USER = the username people log in with (e.g. KWC)
 *   REDFLAG_PIN  = their passcode
 * That login opens ONLY the red flag report: it can read the Red Flag tabs
 * and tick follow-ups, and nothing else in KWC Hub.
 *
 * Tabs are created automatically the first time they're used.
 */

const TABLES = {
  kb:       ['id', 'title', 'category', 'body', 'link', 'pinned', 'updated'],
  sops:     ['id', 'title', 'category', 'steps', 'loom', 'notes', 'pinned', 'updated'],
  replies:  ['id', 'sopId', 'title', 'channel', 'body', 'updated'],
  accounts: ['id', 'platform', 'url', 'username', 'password', 'status', 'notes', 'verified', 'updated'],
  tasks:    ['id', 'date', 'task', 'category', 'priority', 'dueDate', 'status', 'notes', 'completedAt', 'createdAt', 'updated'],
  logs:     ['id', 'date', 'type', 'message', 'via', 'savedAt', 'updated'],
  fees:     ['id', 'classDate', 'classTime', 'client', 'className', 'type', 'membership', 'amount', 'status', 'chargedOn', 'cancelledAt', 'minutesBefore', 'notes', 'attendanceId', 'createdAt', 'updated', 'source', 'pricing', 'teacher', 'cancelledBy', 'method', 'invoiced'],
  feerules: ['id', 'membership', 'lateFee', 'noShowFee', 'notes', 'updated'],
  attendance: ['id', 'date', 'classTime', 'className', 'instructor', 'client', 'membership', 'status', 'cancelledAt', 'notes', 'feeId', 'updated'],
  contacts: ['id', 'date', 'at', 'client', 'by', 'reason', 'status', 'notes', 'created', 'updated'],
  contactreasons: ['id', 'name', 'order', 'updated'],
  rfweeks: ['id', 'weekStart', 'weekEnd', 'file', 'importedAt', 'total', 'groups', 'clients', 'updated'],
  rfclients: ['id', 'weekStart', 'memberId', 'name', 'groups', 'options', 'from', 'to', 'auto', 'lastVisit', 'visits', 'cat', 'vtype', 'lastOpt', 'expiry', 'phone', 'email', 'notes', 'updated'],
  rffollow: ['id', 'weekStart', 'client', 'name', 'sms', 'email', 'call', 'done', 'outcome', 'note', 'updated'],
  visits: ['id', 'weekStart', 'weekEnd', 'client', 'clientId', 'paid', 'signedIn', 'noShows', 'cancelled', 'total', 'contacted', 'notes', 'file', 'imported', 'updated', 'dates'],
};
const TAB_NAMES = { kb: 'Knowledge', sops: 'SOPs', replies: 'Replies', accounts: 'Accounts', tasks: 'Tasks', logs: 'SOD EOD Log', fees: 'Fees', feerules: 'Fee Rules', attendance: 'Attendance', contacts: 'Contact Log', contactreasons: 'Contact Reasons', visits: 'Visit Report', rfweeks: 'Red Flag Weeks', rfclients: 'Red Flag Clients', rffollow: 'Red Flag Follow-ups' };
const HIDDEN = { accounts: true, replies: true };

/* ---------- entry points ---------- */
function doGet() {
  return json_({ ok: true, app: 'KWC Hub API', message: 'This is the KWC Hub data service. Open the app on GitHub Pages.' });
}

function doPost(e) {
  let req;
  try { req = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: 'Bad request.' }); }
  const props = PropertiesService.getScriptProperties();
  const pin = props.getProperty('APP_PIN'), rfPin = props.getProperty('REDFLAG_PIN'), rfUser = props.getProperty('REDFLAG_USER');
  if (!pin) return json_({ ok: false, error: 'APP_PIN is not set. In Apps Script: Project Settings → Script properties → add APP_PIN.' });
  try {
    const role = checkPin_(String(req.pin || ''), pin, rfPin, rfUser, String(req.user || ''));
    if (!role) return json_({ ok: false, error: 'Wrong PIN.' });
    if (role === 'redflag' && !redflagAllowed_(req)) return json_({ ok: false, error: 'This passcode only opens the red flag report.' });
    if (req.action === 'ping') return json_({ ok: true, data: { sheet: ss_().getName(), role: role } });
    return json_({ ok: true, data: handle_(req) });
  }
  catch (err) { return json_({ ok: false, error: err.message || String(err) }); }
}

function handle_(req) {
  switch (req.action) {
    case 'ping':       return { sheet: ss_().getName() };
    case 'listAll':    return listAll_(false);
    case 'list':       return rows_(table_(req.table), false);
    case 'exportAll':  return listAll_(true);
    case 'upsert':     return lock_(() => upsert_(table_(req.table), req.row));
    case 'upsertMany': return lock_(() => upsertMany_(table_(req.table), req.rows || []));
    case 'remove':     return lock_(() => remove_(table_(req.table), req.id));
    case 'removeMany': return lock_(() => removeMany_(table_(req.table), req.ids || []));
    case 'secret':     return secret_(req.id);
    default: throw new Error('Unknown action: ' + req.action);
  }
}

/* ---------- PIN check with a simple lock-out ---------- */
function checkPin_(given, pin, rfPin, rfUser, user) {
  const cache = CacheService.getScriptCache();
  const fails = Number(cache.get('pinFails') || 0);
  if (fails >= 10) throw new Error('Too many wrong PINs. Try again in 15 minutes.');
  if (given === pin) return 'full';
  if (rfPin && given === rfPin && (!rfUser || user.trim().toLowerCase() === rfUser.trim().toLowerCase())) return 'redflag';
  cache.put('pinFails', String(fails + 1), 900);
  return '';
}
/* the red flag login can read the Red Flag tabs and tick follow-ups, nothing else */
const RF_TABLES = { rfweeks: true, rfclients: true, rffollow: true };
function redflagAllowed_(req) {
  if (req.action === 'ping') return true;
  if (req.action === 'list') return RF_TABLES[req.table] === true;
  return (req.action === 'upsert' || req.action === 'upsertMany') && req.table === 'rffollow';
}

/* ---------- sheet helpers ---------- */
function ss_() { return SpreadsheetApp.getActiveSpreadsheet(); }
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function lock_(fn) { const l = LockService.getScriptLock(); l.waitLock(15000); try { return fn(); } finally { l.releaseLock(); } }
function table_(t) { if (!TABLES[t]) throw new Error('Unknown table: ' + t); return t; }

function sheet_(t) {
  const name = TAB_NAMES[t], headers = TABLES[t];
  let sh = ss_().getSheetByName(name);
  if (!sh) {
    sh = ss_().insertSheet(name);
    sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold').setBackground('#4A000D').setFontColor('#F2F1EB');
    sh.setFrozenRows(1);
    sh.getRange(1, 1, sh.getMaxRows(), headers.length).setNumberFormat('@');
    if (HIDDEN[t]) sh.hideSheet();
  } else {
    // add any new columns from later versions
    const have = sh.getRange(1, 1, 1, Math.max(1, sh.getLastColumn())).getDisplayValues()[0];
    headers.forEach(h => { if (have.indexOf(h) < 0) { const c = sh.getLastColumn() + 1; sh.getRange(1, c).setValue(h).setFontWeight('bold'); } });
  }
  return sh;
}
function headers_(sh) { return sh.getRange(1, 1, 1, sh.getLastColumn()).getDisplayValues()[0]; }

function rows_(t, withSecrets) {
  const sh = sheet_(t), last = sh.getLastRow();
  if (last < 2) return [];
  const head = headers_(sh);
  return sh.getRange(2, 1, last - 1, head.length).getDisplayValues()
    .filter(r => r[0])
    .map(r => {
      const o = {};
      head.forEach((h, i) => { if (h) o[h] = r[i]; });
      if (t === 'accounts' && !withSecrets) { o.hasPassword = String(o.password || '').length > 0; delete o.password; }
      return o;
    });
}
function listAll_(withSecrets) {
  const out = {};
  Object.keys(TABLES).forEach(t => out[t] = rows_(t, withSecrets));
  return out;
}

function findRow_(sh, id) {
  const last = sh.getLastRow();
  if (last < 2) return -1;
  const ids = sh.getRange(2, 1, last - 1, 1).getDisplayValues();
  for (let i = 0; i < ids.length; i++) if (ids[i][0] === String(id)) return i + 2;
  return -1;
}

function upsert_(t, row) {
  if (!row || !row.id) throw new Error('Missing id.');
  const sh = sheet_(t), head = headers_(sh);
  let r = findRow_(sh, row.id);
  const existing = r > 0 ? sh.getRange(r, 1, 1, head.length).getDisplayValues()[0] : null;
  const values = head.map((h, i) => {
    if (t === 'accounts' && h === 'password' && (row.password === '__KEEP__' || row.password === undefined)) return existing ? existing[i] : '';
    if (row[h] === undefined) return existing ? existing[i] : '';
    const v = row[h];
    return typeof v === 'object' && v !== null ? JSON.stringify(v) : String(v);
  });
  if (r < 0) r = sh.getLastRow() + 1;
  sh.getRange(r, 1, 1, head.length).setNumberFormat('@').setValues([values]);
  return { id: row.id };
}

/* batch version: updates rows in place and appends new ones in one write */
function upsertMany_(t, rows) {
  if (t === 'accounts') return rows.map(r => upsert_(t, r));
  const sh = sheet_(t), head = headers_(sh), last = sh.getLastRow();
  const ids = last > 1 ? sh.getRange(2, 1, last - 1, 1).getDisplayValues().map(r => r[0]) : [];
  const adds = [];
  rows.forEach(row => {
    if (!row || !row.id) return;
    const i = ids.indexOf(String(row.id));
    if (i >= 0) { upsert_(t, row); return; }
    adds.push(head.map(h => row[h] === undefined || row[h] === null ? '' : (typeof row[h] === 'object' ? JSON.stringify(row[h]) : String(row[h]))));
  });
  if (adds.length) sh.getRange(sh.getLastRow() + 1, 1, adds.length, head.length).setNumberFormat('@').setValues(adds);
  return rows.map(r => ({ id: r.id }));
}

function remove_(t, id) {
  const sh = sheet_(t), r = findRow_(sh, id);
  if (r > 0) sh.deleteRow(r);
  return { id: id };
}

/* delete many rows at once: groups neighbouring rows into one deleteRows call */
function removeMany_(t, ids) {
  const sh = sheet_(t), last = sh.getLastRow();
  if (last < 2 || !ids.length) return { removed: 0 };
  const want = {}; ids.forEach(id => want[String(id)] = true);
  const col = sh.getRange(2, 1, last - 1, 1).getDisplayValues();
  const rows = [];
  col.forEach((r, i) => { if (want[r[0]]) rows.push(i + 2); });
  for (let i = rows.length - 1; i >= 0;) {   // bottom-up so row numbers stay valid
    let j = i; while (j > 0 && rows[j - 1] === rows[j] - 1) j--;
    sh.deleteRows(rows[j], rows[i] - rows[j] + 1);
    i = j - 1;
  }
  return { removed: rows.length };
}

/* passwords only travel one at a time, on request */
function secret_(id) {
  const sh = sheet_('accounts'), head = headers_(sh), r = findRow_(sh, id);
  if (r < 0) throw new Error('Account not found.');
  return sh.getRange(r, head.indexOf('password') + 1).getDisplayValue();
}

/* Run once from the editor to create all tabs (optional) */
function setup() {
  Object.keys(TABLES).forEach(sheet_);
  const s = ss_().getSheetByName('Sheet1');
  if (s && s.getLastRow() === 0 && ss_().getSheets().length > 1) ss_().deleteSheet(s);
}
