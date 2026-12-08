/**
 * KWC Hub backend · Google Apps Script bound to the KWC Hub Google Sheet.
 *
 * Setup (full steps in README.md):
 *  1. Create a Google Sheet, then Extensions > Apps Script. Paste this file in as Code.gs.
 *  2. Project Settings > Script Properties: add STAFF_PASSCODE and ADMIN_PASSCODE.
 *  3. Run setup() once, then Deploy > New deployment > Web app
 *     (Execute as: Me, Who has access: Anyone). Copy the /exec URL into config.js.
 *
 * Passwords for the Accounts page live only in the hidden "Secrets" tab of this Sheet
 * and are returned only when the admin passcode is given. Nothing secret goes to GitHub.
 */

var TABLES = {
  kb:       ['id', 'title', 'category', 'tags', 'body', 'pinned', 'created', 'updated'],
  replies:  ['id', 'name', 'channel', 'body', 'created', 'updated'],
  sops:     ['id', 'title', 'category', 'video', 'steps', 'notes', 'pinned', 'created', 'updated'],
  accounts: ['id', 'platform', 'url', 'username', 'owner', 'status', 'twofa', 'notes', 'created', 'updated'],
  tasks:    ['id', 'date', 'title', 'priority', 'status', 'notes', 'created', 'updated'],
  daylog:   ['id', 'date', 'type', 'message', 'sentAt', 'created', 'updated'],
};
var SHEET_NAMES = { kb: 'Knowledge', replies: 'Replies', sops: 'SOPs', accounts: 'Accounts', tasks: 'Tasks', daylog: 'SOD_EOD_Log' };
var SECRETS = 'Secrets';

/* ---------------- entry points ---------------- */
function doGet() {
  return json_({ ok: true, result: 'KWC Hub backend is running. Use POST.' });
}

function doPost(e) {
  try {
    var req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var props = PropertiesService.getScriptProperties();
    var staff = props.getProperty('STAFF_PASSCODE');
    if (!staff) return fail_('The STAFF_PASSCODE script property is not set yet.', 'SETUP');
    if (!safeEq_(String(req.key || ''), staff)) { Utilities.sleep(800); return fail_('Wrong passcode', 'AUTH'); }

    switch (req.action) {
      case 'ping':     return ok_({ ok: true });
      case 'loadAll':  return ok_(loadAll_());
      case 'save':     return ok_(withLock_(function () { return upsert_(req.table, [req.row])[0]; }));
      case 'saveMany': return ok_(withLock_(function () { return upsert_(req.table, req.rows || []); }));
      case 'remove':   return ok_(withLock_(function () { return remove_(req.table, req.id); }));
      case 'reveal':   requireAdmin_(req); return ok_(getSecret_(req.id));
      case 'setSecret':requireAdmin_(req); return ok_(withLock_(function () { return setSecret_(req.id, req.password); }));
      default:         return fail_('Unknown action');
    }
  } catch (err) {
    return fail_(err && err.message ? err.message : String(err), err && err.code);
  }
}

/** Run once from the editor to create every tab. */
function setup() {
  Object.keys(TABLES).forEach(function (t) { sheet_(t); });
  var s = secretsSheet_();
  s.hideSheet();
  SpreadsheetApp.getActive().toast('KWC Hub tabs are ready.');
}

/* ---------------- data ---------------- */
function loadAll_() {
  var out = {};
  Object.keys(TABLES).forEach(function (t) { out[t] = readAll_(t); });
  return out;
}

function sheet_(table) {
  if (!TABLES[table]) throw new Error('Unknown table: ' + table);
  var ss = SpreadsheetApp.getActive(), name = SHEET_NAMES[table];
  var sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, TABLES[table].length).setValues([TABLES[table]]).setFontWeight('bold');
    sh.setFrozenRows(1);
    sh.getRange('A:Z').setNumberFormat('@'); // keep dates and IDs as plain text
  }
  return sh;
}

function readAll_(table) {
  var sh = sheet_(table), vals = sh.getDataRange().getValues();
  if (vals.length < 2) return [];
  var head = vals[0];
  return vals.slice(1).filter(function (r) { return r[0] !== ''; }).map(function (r) {
    var o = {};
    head.forEach(function (h, i) { o[h] = r[i] instanceof Date ? Utilities.formatDate(r[i], 'Australia/Melbourne', 'yyyy-MM-dd') : r[i]; });
    return o;
  });
}

function upsert_(table, rows) {
  var sh = sheet_(table), cols = TABLES[table];
  var ids = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().map(function (r) { return String(r[0]); }) : [];
  var out = [], appends = [];
  rows.forEach(function (row) {
    if (!row) return;
    if (!row.id) row.id = Utilities.getUuid().slice(0, 12);
    if (!row.created) row.created = new Date().toISOString();
    row.updated = new Date().toISOString();
    var values = cols.map(function (c) { var v = row[c]; return v === undefined || v === null ? '' : (typeof v === 'boolean' ? (v ? 'TRUE' : 'FALSE') : String(v)); });
    var i = ids.indexOf(String(row.id));
    if (i >= 0) sh.getRange(i + 2, 1, 1, cols.length).setValues([values]);
    else { appends.push(values); ids.push(String(row.id)); }
    var clean = {}; cols.forEach(function (c, k) { clean[c] = values[k]; }); out.push(clean);
  });
  if (appends.length) sh.getRange(sh.getLastRow() + 1, 1, appends.length, cols.length).setValues(appends);
  return out;
}

function remove_(table, id) {
  var sh = sheet_(table);
  if (sh.getLastRow() < 2) return false;
  var ids = sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues();
  for (var i = ids.length - 1; i >= 0; i--) if (String(ids[i][0]) === String(id)) sh.deleteRow(i + 2);
  if (table === 'accounts') setSecret_(id, '');
  return true;
}

/* ---------------- secrets ---------------- */
function secretsSheet_() {
  var ss = SpreadsheetApp.getActive(), sh = ss.getSheetByName(SECRETS);
  if (!sh) {
    sh = ss.insertSheet(SECRETS);
    sh.getRange(1, 1, 1, 3).setValues([['accountId', 'password', 'updated']]).setFontWeight('bold');
    sh.getRange('A:C').setNumberFormat('@');
    sh.hideSheet();
  }
  return sh;
}
function getSecret_(id) {
  var sh = secretsSheet_(), vals = sh.getDataRange().getValues();
  for (var i = 1; i < vals.length; i++) if (String(vals[i][0]) === String(id)) return String(vals[i][1]);
  return '';
}
function setSecret_(id, password) {
  if (!id) throw new Error('Missing account');
  var sh = secretsSheet_(), vals = sh.getDataRange().getValues();
  for (var i = vals.length - 1; i >= 1; i--) if (String(vals[i][0]) === String(id)) sh.deleteRow(i + 1);
  if (password) sh.appendRow([String(id), String(password), new Date().toISOString()]);
  return true;
}
function requireAdmin_(req) {
  var admin = PropertiesService.getScriptProperties().getProperty('ADMIN_PASSCODE');
  if (!admin) { var e = new Error('The ADMIN_PASSCODE script property is not set yet.'); e.code = 'ADMIN'; throw e; }
  if (!safeEq_(String(req.admin || ''), admin)) { Utilities.sleep(800); var e2 = new Error('Wrong admin passcode'); e2.code = 'ADMIN'; throw e2; }
}

/* ---------------- helpers ---------------- */
function withLock_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return fn(); } finally { lock.releaseLock(); }
}
function safeEq_(a, b) {
  if (a.length !== b.length) return false;
  var r = 0; for (var i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
function ok_(result) { return json_({ ok: true, result: result }); }
function fail_(msg, code) { return json_({ ok: false, error: msg, code: code || '' }); }
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
