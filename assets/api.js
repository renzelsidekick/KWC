/* Data layer. Talks to the Google Apps Script backend, or to localStorage in demo mode. */
(function () {
  const CFG = window.KWC_CONFIG || {};
  const DEMO = !CFG.API_URL;
  const KEY_STORE = 'kwc.key';
  const TABLES = ['kb', 'replies', 'sops', 'accounts', 'tasks', 'daylog'];

  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const nowIso = () => new Date().toISOString();

  /* ---------- remote ---------- */
  async function call(action, payload) {
    const body = JSON.stringify(Object.assign({ action, key: sessionKey() }, payload || {}));
    const res = await fetch(CFG.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body, redirect: 'follow' });
    if (!res.ok) throw new Error('Server error ' + res.status);
    const data = await res.json();
    if (!data.ok) { const e = new Error(data.error || 'Request failed'); e.code = data.code; throw e; }
    return data.result;
  }

  /* ---------- demo (this browser only) ---------- */
  const dkey = t => 'kwc.demo.' + t;
  function dget(t) { try { const v = JSON.parse(localStorage.getItem(dkey(t))); if (v) return v; } catch (e) {} const s = (window.KWC_SEED && window.KWC_SEED[t]) || []; dset(t, s); return s.slice(); }
  function dset(t, rows) { localStorage.setItem(dkey(t), JSON.stringify(rows)); }

  function sessionKey() { try { return localStorage.getItem(KEY_STORE) || ''; } catch (e) { return ''; } }

  const API = {
    demo: DEMO,
    tables: TABLES,
    hasSession: () => DEMO || !!sessionKey(),
    async login(passcode) {
      if (DEMO) { localStorage.setItem(KEY_STORE, 'demo'); return { ok: true }; }
      localStorage.setItem(KEY_STORE, passcode);
      try { return await call('ping'); } catch (e) { localStorage.removeItem(KEY_STORE); throw e; }
    },
    logout() { localStorage.removeItem(KEY_STORE); },
    async loadAll() {
      if (DEMO) { const o = {}; TABLES.forEach(t => o[t] = dget(t)); return o; }
      return call('loadAll');
    },
    async save(table, row) {
      row = Object.assign({}, row);
      if (!row.id) { row.id = uid(); row.created = nowIso(); }
      row.updated = nowIso();
      if (DEMO) {
        const rows = dget(table); const i = rows.findIndex(r => r.id === row.id);
        if (i >= 0) rows[i] = Object.assign(rows[i], row); else rows.push(row);
        dset(table, rows); return row;
      }
      return call('save', { table, row });
    },
    async saveMany(table, list) {
      if (DEMO) { const out = []; for (const r of list) out.push(await API.save(table, r)); return out; }
      list = list.map(r => Object.assign({}, r, r.id ? {} : { id: uid(), created: nowIso() }, { updated: nowIso() }));
      return call('saveMany', { table, rows: list });
    },
    async remove(table, id) {
      if (DEMO) { dset(table, dget(table).filter(r => r.id !== id)); return true; }
      return call('remove', { table, id });
    },
    /* Passwords live only in the Google Sheet's hidden Secrets tab and need the admin passcode. */
    async reveal(accountId, admin) {
      if (DEMO) throw new Error('Passwords can only be stored once the Google Sheet is connected.');
      return call('reveal', { id: accountId, admin });
    },
    async setSecret(accountId, password, admin) {
      if (DEMO) throw new Error('Passwords can only be stored once the Google Sheet is connected.');
      return call('setSecret', { id: accountId, password, admin });
    },
    resetDemo() { TABLES.forEach(t => localStorage.removeItem(dkey(t))); },
  };
  window.API = API;
})();
