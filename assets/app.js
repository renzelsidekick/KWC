/* KWC Hub · knowledge base, SOPs, accounts, SOD and EOD tracker */
(function () {
'use strict';
const CFG = window.KWC_CONFIG || {};
const TZ = CFG.TIMEZONE || 'Australia/Melbourne';

/* ================= icons ================= */
const sv = (d, w) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w || 2}" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const I = {
  home: sv('<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/>'),
  book: sv('<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/>'),
  list: sv('<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2"/>'),
  key: sv('<circle cx="8" cy="15" r="4"/><path d="M10.8 12.2L20 3M17 6l3 3"/>'),
  sun: sv('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
  out: sv('<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>'),
  plus: sv('<path d="M12 5v14M5 12h14"/>', 2.4),
  edit: sv('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>'),
  trash: sv('<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>'),
  copy: sv('<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>'),
  ext: sv('<path d="M14 4h6v6M20 4l-9 9M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/>'),
  pin: sv('<path d="M12 17v5M9 3h6l-1 6 4 4H6l4-4z"/>'),
  eye: sv('<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
  play: sv('<polygon points="6 4 20 12 6 20 6 4"/>'),
  back: sv('<path d="M15 6l-6 6 6 6"/>', 2.2),
  sync: sv('<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>'),
};

/* ================= utils ================= */
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeUrl = u => { u = String(u || '').trim(); if (!u) return ''; if (!/^https?:\/\//i.test(u)) u = 'https://' + u; return /^https?:\/\/[^\s"'<>]+$/i.test(u) ? u : ''; };
const linkify = s => esc(s).replace(/(https?:\/\/[^\s<]+)/g, u => `<a href="${u}" target="_blank" rel="noopener">${u.length > 60 ? u.slice(0, 57) + '…' : u}</a>`);
const norm = s => String(s || '').toLowerCase();
const bool = v => v === true || v === 'TRUE' || v === 'true';

function ymd(d) { return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d || new Date()); }
const today = () => ymd(new Date());
function parseYmd(s) { const [y, m, d] = String(s).split('-').map(Number); return new Date(Date.UTC(y, m - 1, d, 12)); }
function addDays(s, n) { const d = parseYmd(s); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
function fmtDate(s, opts) { if (!s) return ''; return parseYmd(s).toLocaleDateString('en-AU', Object.assign({ timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' }, opts || {})); }
function fmtLong(s) { return fmtDate(s, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); }
function fmtTime(iso) { if (!iso) return ''; return new Date(iso).toLocaleTimeString('en-AU', { timeZone: TZ, hour: 'numeric', minute: '2-digit' }); }
function hourNow() { return Number(new Intl.DateTimeFormat('en-AU', { timeZone: TZ, hour: 'numeric', hourCycle: 'h23' }).format(new Date())); }

function toast(m) { const t = $('toast'); t.textContent = m; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 2400); }
async function copyText(text, label) {
  try { await navigator.clipboard.writeText(text); toast((label || 'Text') + ' copied'); return true; }
  catch (e) {
    const ta = document.createElement('textarea'); ta.value = text; ta.style.cssText = 'position:fixed;top:-1000px'; document.body.appendChild(ta); ta.select();
    const ok = document.execCommand('copy'); ta.remove(); toast(ok ? (label || 'Text') + ' copied' : 'Copy blocked. Try again.'); return ok;
  }
}

/* minimal formatting for knowledge base articles: #### headings, - bullets, **bold**, links */
function richText(src) {
  const lines = String(src || '').split('\n'); let html = '', inList = false;
  const inline = s => linkify(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  for (const raw of lines) {
    const l = raw.trim();
    if (/^[-•*]\s+/.test(l)) { if (!inList) { html += '<ul>'; inList = true; } html += '<li>' + inline(l.replace(/^[-•*]\s+/, '')) + '</li>'; continue; }
    if (inList) { html += '</ul>'; inList = false; }
    if (/^#{1,4}\s+/.test(l)) html += '<h4>' + inline(l.replace(/^#{1,4}\s+/, '')) + '</h4>';
    else if (l) html += '<p style="margin:0 0 8px">' + inline(l) + '</p>';
  }
  if (inList) html += '</ul>';
  return html;
}
const stepsOf = s => String(s || '').split(/\n+/).map(x => x.trim().replace(/^(\d{1,2}[.)]|[-•●*])\s*/, '')).filter(Boolean);

/* ================= state ================= */
const D = { kb: [], replies: [], sops: [], accounts: [], tasks: [], daylog: [] };
const S = {
  q: '', cat: 'All', kbTab: 'articles', dayTab: 'tasks', day: today(), taskFilter: 'day',
  month: today().slice(0, 7), trkSel: null, stepsDone: {}, fill: {}, secret: {}, loaded: false,
};

async function persist(table, row) {
  try {
    const saved = await API.save(table, row);
    const i = D[table].findIndex(r => r.id === saved.id);
    if (i >= 0) D[table][i] = saved; else D[table].push(saved);
    return saved;
  } catch (e) { handleErr(e); throw e; }
}
async function destroy(table, id) {
  try { await API.remove(table, id); D[table] = D[table].filter(r => r.id !== id); }
  catch (e) { handleErr(e); throw e; }
}
function handleErr(e) {
  if (e && e.code === 'AUTH') { API.logout(); toast('Please sign in again'); return boot(); }
  toast((e && e.message) || String(e));
}

/* ================= modal ================= */
function openModal(html) { $('modalBox').innerHTML = html; $('modal').classList.add('show'); const f = $('modalBox').querySelector('input,textarea,select'); if (f) setTimeout(() => f.focus(), 30); }
function closeModal() { $('modal').classList.remove('show'); }
$('modal').addEventListener('mousedown', e => { if (e.target.id === 'modal') closeModal(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });
function confirmBox(title, text, ok) {
  return new Promise(res => {
    openModal(`<h2 style="font-size:22px">${esc(title)}</h2><p class="muted">${esc(text)}</p>
      <div class="row" style="justify-content:flex-end;margin-top:18px"><button class="btn" id="cfNo">Cancel</button><button class="btn primary" id="cfYes">${esc(ok || 'Delete')}</button></div>`);
    $('cfNo').onclick = () => { closeModal(); res(false); };
    $('cfYes').onclick = () => { closeModal(); res(true); };
  });
}
const modalHead = t => `<div class="row between"><h2 style="font-size:24px">${esc(t)}</h2><button class="icon" onclick="KWC.closeModal()">✕</button></div>`;
const modalFoot = (saveFn, label) => `<div class="row" style="justify-content:flex-end;margin-top:20px"><button class="btn" onclick="KWC.closeModal()">Cancel</button><button class="btn primary" onclick="${saveFn}">${esc(label || 'Save')}</button></div>`;

/* ================= routing & shell ================= */
const NAV = [
  ['home', 'Home', I.home], ['kb', 'Knowledge', I.book], ['sops', 'SOPs', I.list],
  ['accounts', 'Accounts', I.key], ['day', 'SOD / EOD', I.sun],
];
function route() { const [view, id] = (location.hash.replace(/^#\/?/, '') || 'home').split('/'); return { view: NAV.some(n => n[0] === view) ? view : 'home', id: id ? decodeURIComponent(id) : '' }; }
function go(view, id) { const h = '#' + view + (id ? '/' + encodeURIComponent(id) : ''); if (location.hash === h) render(); else location.hash = h; }
window.addEventListener('hashchange', () => { S.q = ''; render(); });

function shell() {
  const r = route();
  $('root').innerHTML = `<div class="app">
    <nav class="rail"><div class="brand" title="${esc(CFG.STUDIO_NAME)}">K</div>
      ${NAV.map(([k, l, ic]) => `<a class="rbtn ${r.view === k ? 'active' : ''}" href="#${k}">${ic}${l}</a>`).join('')}
      <div class="grow"></div>
      <button class="rbtn" onclick="KWC.reload()" title="Refresh from the sheet">${I.sync}Sync</button>
      ${API.demo ? '' : `<button class="rbtn" onclick="KWC.logout()" title="Sign out">${I.out}Sign out</button>`}
    </nav>
    <main class="main" id="main"><div class="inner" id="view"></div></main></div>`;
}
function render() {
  if (!$('view')) shell();
  const r = route();
  document.querySelectorAll('.rbtn[href]').forEach(a => a.classList.toggle('active', a.getAttribute('href') === '#' + r.view));
  const banner = API.demo ? `<div class="banner"><b>Demo mode.</b> Changes save to this browser only. Connect the Google Sheet in <code>config.js</code> to share data with the team.</div>` : '';
  const V = { home: vHome, kb: vKb, sops: vSops, accounts: vAccounts, day: vDay }[r.view];
  $('view').innerHTML = banner + V(r.id);
  if (r.view === 'day') afterDay();
  if (r.view === 'kb' && S.kbTab === 'replies' && r.id) updatePreview();
}

/* ================= login ================= */
function vLogin(err) {
  $('root').innerHTML = `<div class="login"><form class="box" id="loginForm">
    <div class="eyebrow">${esc(CFG.STUDIO_SHORT || CFG.STUDIO_NAME)}</div>
    <h1>KWC <span class="accent">Hub</span></h1>
    <p class="muted" style="margin:0 0 18px">Enter the team passcode to continue.</p>
    <input class="input" type="password" id="pass" autocomplete="current-password" placeholder="Team passcode" style="text-align:center">
    ${err ? `<div class="small" style="color:var(--bad);margin-top:8px">${esc(err)}</div>` : ''}
    <button class="btn primary block" style="margin-top:14px" type="submit">Sign in</button></form></div>`;
  $('loginForm').onsubmit = async e => {
    e.preventDefault();
    const btn = e.target.querySelector('button'); btn.disabled = true; btn.textContent = 'Checking…';
    try { await API.login($('pass').value.trim()); boot(); } catch (er) { vLogin(er.message || 'Wrong passcode'); }
  };
  setTimeout(() => $('pass') && $('pass').focus(), 30);
}

/* ================= HOME ================= */
const QUOTES = [
  'Every client who walks in today is a chance to make their day. Start with a smile.',
  'Small steps, done well, add up to a great studio.',
  'Progress over perfection. One step at a time.',
  'A warm hello goes a long way. Bring the good energy today.',
  'Today is a fresh start. Make it a strong one.',
  'Kindness is free and it\'s contagious. Pass it on today.',
  'You make this studio run. Thank you for showing up.',
];
function vHome() {
  const t = today(), h = hourNow();
  const part = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  const tasks = D.tasks.filter(x => x.date === t), done = tasks.filter(x => x.status === 'Completed').length;
  const sod = D.daylog.find(l => l.date === t && l.type === 'SOD'), eod = D.daylog.find(l => l.date === t && l.type === 'EOD');
  const pinned = [...D.sops.filter(s => bool(s.pinned)).map(s => ['sops', s]), ...D.kb.filter(s => bool(s.pinned)).map(s => ['kb', s])];
  const overdue = D.tasks.filter(x => x.date < t && x.status !== 'Completed').length;
  return `<div class="welcome">
      <div class="grow" style="z-index:1;min-width:240px">
        <div class="date">${esc(fmtLong(t))} · ${esc(CFG.STUDIO_SHORT || CFG.STUDIO_NAME)}</div>
        <h1>${part}${CFG.MY_NAME ? ', <span class="accent">' + esc(CFG.MY_NAME) + '</span>' : ''}</h1>
        <div class="tag">Start the day with a smile.</div>
        <div class="quote">“${esc(QUOTES[(Number(t.slice(8)) + Number(t.slice(5, 7))) % QUOTES.length])}”</div>
      </div>
      <div class="side">
        <div class="wstat"><span>Today</span><b>${done}/${tasks.length}</b></div>
        <div class="wstat"><span>SOD</span><b>${sod ? '✓' : '–'}</b></div>
        <div class="wstat"><span>EOD</span><b>${eod ? '✓' : '–'}</b></div>
      </div></div>
    <div class="grid g3 mt">
      <div class="card"><div class="lbl">Start of day</div>
        <p class="muted small" style="margin:6px 0 12px">${sod ? 'Sent at ' + esc(fmtTime(sod.sentAt)) : 'Plan today\'s tasks and send your SOD.'}</p>
        <a class="btn ${sod ? '' : 'primary'} block" href="#day" onclick="KWC.dayTab('${sod ? 'tasks' : 'messages'}')">${sod ? 'Open today' : 'Write SOD'}</a></div>
      <div class="card"><div class="lbl">End of day</div>
        <p class="muted small" style="margin:6px 0 12px">${eod ? 'Sent at ' + esc(fmtTime(eod.sentAt)) : `${tasks.length - done} task${tasks.length - done === 1 ? '' : 's'} still open today.`}</p>
        <a class="btn ${sod && !eod ? 'primary' : ''} block" href="#day" onclick="KWC.dayTab('messages')">Write EOD</a></div>
      <div class="card"><div class="lbl">Overdue tasks</div>
        <div class="stat"><div class="n">${overdue}</div></div>
        <a class="btn block" href="#day" onclick="KWC.dayTab('tasks');KWC.taskFilter('overdue')">Review</a></div>
    </div>
    <div class="grid g2 mt">
      <div class="card"><h3>Pinned</h3>
        ${pinned.length ? pinned.map(([v, s]) => `<a class="item" href="#${v}/${encodeURIComponent(s.id)}"><div class="txt"><div class="t">${esc(s.title)}</div><div class="meta">${v === 'sops' ? 'SOP' : 'Knowledge'} · ${esc(s.category || '')}</div></div></a>`).join('') : '<div class="empty small">Pin an SOP or article and it will show here.</div>'}
      </div>
      <div class="card"><h3>Quick links</h3>
        <div class="row" style="margin-top:12px">${(CFG.LINKS || []).map(l => safeUrl(l.url) ? `<a class="btn" href="${esc(safeUrl(l.url))}" target="_blank" rel="noopener">${esc(l.label)} ${I.ext}</a>` : '').join('')}</div>
        <div class="grid g3" style="margin-top:16px">
          <div><div class="lbl">SOPs</div><div class="stat"><div class="n">${D.sops.length}</div></div></div>
          <div><div class="lbl">Articles</div><div class="stat"><div class="n">${D.kb.length}</div></div></div>
          <div><div class="lbl">Accounts</div><div class="stat"><div class="n">${D.accounts.length}</div></div></div>
        </div>
      </div>
    </div>`;
}

/* ================= shared list/detail helpers ================= */
function searchBar(placeholder) { return `<input class="input" id="q" placeholder="${esc(placeholder)}" value="${esc(S.q)}" oninput="KWC.search(this.value)">`; }
function catChips(rows) {
  const cats = ['All', ...Array.from(new Set(rows.map(r => r.category).filter(Boolean))).sort()];
  if (cats.length < 3) return '';
  return `<div class="chips" style="margin:10px 0">${cats.map(c => `<button class="chip ${S.cat === c ? 'active' : ''}" onclick="KWC.cat('${esc(c).replace(/'/g, '&#39;')}')">${esc(c)}</button>`).join('')}</div>`;
}
function filterRows(rows, fields) {
  const q = norm(S.q);
  return rows.filter(r => (S.cat === 'All' || r.category === S.cat) && (!q || fields.some(f => norm(r[f]).includes(q))));
}
function grouped(rows, view, metaFn, selId) {
  if (!rows.length) return '<div class="empty small">Nothing found.</div>';
  const pins = rows.filter(r => bool(r.pinned)), rest = rows.filter(r => !bool(r.pinned));
  const groups = {}; rest.forEach(r => (groups[r.category || 'General'] = groups[r.category || 'General'] || []).push(r));
  const item = r => `<a class="item ${r.id === selId ? 'active' : ''}" href="#${view}/${encodeURIComponent(r.id)}"><div class="txt"><div class="t">${bool(r.pinned) ? '📌 ' : ''}${esc(r.title || r.name || r.platform)}</div><div class="meta">${metaFn(r)}</div></div></a>`;
  let html = pins.length ? '<div class="grouplbl">Pinned</div>' + pins.map(item).join('') : '';
  Object.keys(groups).sort().forEach(g => { html += `<div class="grouplbl">${esc(g)}</div>` + groups[g].sort((a, b) => String(a.title || a.platform).localeCompare(b.title || b.platform)).map(item).join(''); });
  return html;
}
const backBtn = view => `<a class="btn sm backbtn" href="#${view}" style="margin-bottom:12px">${I.back} Back</a>`;

/* ================= KNOWLEDGE BASE ================= */
function vKb(id) {
  const isReplies = S.kbTab === 'replies';
  const head = `<div class="pagehead"><div><div class="eyebrow">Knowledge base</div><h1>Know <span class="accent">how</span></h1><div class="sub">Studio info, policies and saved replies, all in one place.</div></div>
    <div class="row"><div class="chips"><button class="chip ${!isReplies ? 'active' : ''}" onclick="KWC.kbTab('articles')">Articles</button><button class="chip ${isReplies ? 'active' : ''}" onclick="KWC.kbTab('replies')">Saved replies</button></div>
    <button class="btn primary" onclick="KWC.${isReplies ? 'editReply' : 'editArticle'}()">${I.plus} New ${isReplies ? 'reply' : 'article'}</button></div></div>`;
  if (isReplies) return head + vReplies(id);
  const rows = filterRows(D.kb, ['title', 'body', 'tags', 'category']);
  const a = D.kb.find(r => r.id === id);
  return head + `<div class="split ${a ? 'detail' : ''}"><div class="listcol">${searchBar('Search articles…')}${catChips(D.kb)}<div class="list" style="margin-top:10px">${grouped(rows, 'kb', r => esc(r.tags || r.category || ''), id)}</div></div>
    <div class="detailcol">${a ? `${backBtn('kb')}<div class="card doc">
      <div class="row between"><div><div class="eyebrow">${esc(a.category || 'General')}</div><h2>${esc(a.title)}</h2></div>
      <div class="row"><button class="icon" title="Pin" onclick="KWC.togglePin('kb','${esc(a.id)}')" style="${bool(a.pinned) ? 'color:var(--wine)' : ''}">${I.pin}</button><button class="icon" title="Edit" onclick="KWC.editArticle('${esc(a.id)}')">${I.edit}</button><button class="icon" title="Delete" onclick="KWC.del('kb','${esc(a.id)}')">${I.trash}</button></div></div>
      ${a.tags ? `<div class="row" style="margin-top:8px">${a.tags.split(',').map(t => t.trim()).filter(Boolean).map(t => `<span class="pill">${esc(t)}</span>`).join('')}</div>` : ''}
      <div class="body" style="margin-top:14px">${richText(a.body)}</div>
      <div class="small muted" style="margin-top:16px">Updated ${esc(a.updated ? new Date(a.updated).toLocaleDateString('en-AU') : '')}</div></div>`
      : `<div class="card empty">Pick an article on the left, or add a new one.</div>`}</div></div>`;
}
function editArticle(id) {
  const a = D.kb.find(r => r.id === id) || {};
  openModal(`${modalHead(a.id ? 'Edit article' : 'New article')}<input type="hidden" id="fId" value="${esc(a.id || '')}">
    <div class="field"><label>Title</label><input class="input" id="fTitle" value="${esc(a.title || '')}"></div>
    <div class="f2"><div class="field"><label>Category</label><input class="input" id="fCat" list="kbCats" value="${esc(a.category || '')}" placeholder="e.g. Studio, Sales, Policies"><datalist id="kbCats">${[...new Set(D.kb.map(r => r.category).filter(Boolean))].map(c => `<option value="${esc(c)}">`).join('')}</datalist></div>
    <div class="field"><label>Tags (comma separated)</label><input class="input" id="fTags" value="${esc(a.tags || '')}"></div></div>
    <div class="field"><label>Content</label><textarea class="input" id="fBody" rows="12" placeholder="Write freely. Use #### for a heading and - for bullet points.">${esc(a.body || '')}</textarea></div>
    <label class="row small" style="margin-top:12px;gap:8px"><input type="checkbox" id="fPin" ${bool(a.pinned) ? 'checked' : ''}> Pin to home page</label>
    ${modalFoot('KWC.saveArticle()')}`);
}
async function saveArticle() {
  const title = $('fTitle').value.trim(); if (!title) return toast('Add a title');
  const row = { id: $('fId').value || undefined, title, category: $('fCat').value.trim(), tags: $('fTags').value.trim(), body: $('fBody').value, pinned: $('fPin').checked };
  closeModal(); const s = await persist('kb', Object.assign({}, D.kb.find(r => r.id === row.id), row)); go('kb', s.id);
}

/* ---- saved replies with {fill-in} fields ---- */
const fieldsOf = body => Array.from(new Set((String(body).match(/\{([^}|]+)(\|[^}]*)?\}/g) || []).map(m => m.slice(1, -1).split('|')[0].trim()))).filter(f => !/^date$/i.test(f));
function fillText(body, vals) {
  return String(body).replace(/\{([^}]+)\}/g, (m, inner) => {
    const k = inner.split('|')[0].trim();
    if (/^date$/i.test(k)) return fmtLong(today());
    return vals[k] ? vals[k] : m;
  });
}
function vReplies(id) {
  const q = norm(S.q);
  const rows = D.replies.filter(r => !q || norm(r.name + ' ' + r.body + ' ' + r.channel).includes(q));
  const r = D.replies.find(x => x.id === id);
  const list = rows.length ? rows.sort((a, b) => String(a.name).localeCompare(b.name)).map(x => `<a class="item ${x.id === id ? 'active' : ''}" href="#kb/${encodeURIComponent(x.id)}"><div class="txt"><div class="t">${esc(x.name)}</div><div class="meta">${esc(x.channel || '')} · ${esc(String(x.body || '').slice(0, 60))}</div></div></a>`).join('') : '<div class="empty small">No saved replies yet.</div>';
  let detail = '<div class="card empty">Pick a saved reply to fill it in and copy.</div>';
  if (r) {
    const vals = S.fill[r.id] || (S.fill[r.id] = {});
    const fields = fieldsOf(r.body);
    detail = `${backBtn('kb')}<div class="card"><div class="row between"><div><div class="eyebrow">${esc(r.channel || 'Reply')}</div><h2>${esc(r.name)}</h2></div>
      <div class="row"><button class="icon" title="Edit" onclick="KWC.editReply('${esc(r.id)}')">${I.edit}</button><button class="icon" title="Delete" onclick="KWC.del('replies','${esc(r.id)}')">${I.trash}</button></div></div>
      ${fields.length ? `<div class="fills">${fields.map(f => `<div><label class="lbl">${esc(f)}</label><input class="input" data-fill="${esc(f)}" value="${esc(vals[f] || '')}" oninput="KWC.setFill('${esc(r.id)}',this.dataset.fill,this.value)"></div>`).join('')}</div>` : ''}
      <div class="preview" id="replyPreview" style="margin-top:12px"></div>
      <div class="row" style="margin-top:14px"><button class="btn primary" onclick="KWC.copyReply('${esc(r.id)}')">${I.copy} Copy</button>${fields.length ? `<button class="btn" onclick="KWC.clearFill('${esc(r.id)}')">Clear</button>` : ''}</div></div>`;
  }
  return `<div class="split ${r ? 'detail' : ''}"><div class="listcol">${searchBar('Search replies…')}<div class="list" style="margin-top:10px">${list}</div></div><div class="detailcol">${detail}</div></div>`;
}
function updatePreview() { const r = D.replies.find(x => x.id === route().id); if (r && $('replyPreview')) $('replyPreview').textContent = fillText(r.body, S.fill[r.id] || {}); }
function editReply(id) {
  const r = D.replies.find(x => x.id === id) || {};
  const chans = ['SMS', 'Email', 'Mindbody message', 'Instagram DM', 'Facebook', 'Google review', 'Phone script', 'Other'];
  openModal(`${modalHead(r.id ? 'Edit reply' : 'New saved reply')}<input type="hidden" id="fId" value="${esc(r.id || '')}">
    <div class="f2"><div class="field"><label>Name</label><input class="input" id="fName" value="${esc(r.name || '')}" placeholder="e.g. We missed you (SMS)"></div>
    <div class="field"><label>Channel</label><select class="input" id="fChan">${chans.map(c => `<option ${r.channel === c ? 'selected' : ''}>${c}</option>`).join('')}</select></div></div>
    <div class="field"><label>Text</label><textarea class="input" id="fBody" rows="9" placeholder="Hi {First name}, …">${esc(r.body || '')}</textarea>
    <div class="small muted" style="margin-top:6px">Put changeable details in curly brackets, like <b>{First name}</b>. You get a fill-in box for each one. <b>{Date}</b> fills in automatically.</div></div>
    ${modalFoot('KWC.saveReply()')}`);
}
async function saveReply() {
  const name = $('fName').value.trim(); if (!name) return toast('Add a name');
  const row = { id: $('fId').value || undefined, name, channel: $('fChan').value, body: $('fBody').value };
  closeModal(); S.kbTab = 'replies'; const s = await persist('replies', row); go('kb', s.id);
}

/* ================= SOPs ================= */
function vSops(id) {
  const rows = filterRows(D.sops, ['title', 'steps', 'notes', 'category']);
  const s = D.sops.find(r => r.id === id);
  let detail = '<div class="card empty">Pick an SOP on the left, or add a new one.</div>';
  if (s) {
    const steps = stepsOf(s.steps), done = S.stepsDone[s.id] || {};
    const n = steps.filter((_, i) => done[i]).length;
    const vid = safeUrl(s.video);
    detail = `${backBtn('sops')}<div class="card doc"><div class="row between"><div><div class="eyebrow">${esc(s.category || 'General')}</div><h2>${esc(s.title)}</h2></div>
      <div class="row"><button class="icon" title="Pin" onclick="KWC.togglePin('sops','${esc(s.id)}')" style="${bool(s.pinned) ? 'color:var(--wine)' : ''}">${I.pin}</button><button class="icon" title="Edit" onclick="KWC.editSop('${esc(s.id)}')">${I.edit}</button><button class="icon" title="Delete" onclick="KWC.del('sops','${esc(s.id)}')">${I.trash}</button></div></div>
      ${vid ? `<a class="btn tan" style="margin-top:12px" href="${esc(vid)}" target="_blank" rel="noopener">${I.play} Watch walkthrough</a>` : ''}
      ${steps.length ? `<div class="row between" style="margin-top:16px"><div class="lbl">Steps · ${n} of ${steps.length} done</div>${n ? `<button class="btn sm" onclick="KWC.resetSteps('${esc(s.id)}')">Reset</button>` : ''}</div>
        <div class="bar" style="margin-top:8px"><i style="width:${Math.round(n / steps.length * 100)}%"></i></div>
        <ol class="steps">${steps.map((t, i) => `<li class="${done[i] ? 'done' : ''}" onclick="KWC.step('${esc(s.id)}',${i})"><span>${linkify(t)}</span></li>`).join('')}</ol>` : '<p class="muted">No steps yet.</p>'}
      ${s.notes ? `<div class="lbl" style="margin-top:16px">Notes</div><div class="note" style="margin-top:6px">${linkify(s.notes)}</div>` : ''}
      <div class="row" style="margin-top:16px"><button class="btn" onclick="KWC.copySop('${esc(s.id)}')">${I.copy} Copy steps</button><span class="small muted">Updated ${esc(s.updated ? new Date(s.updated).toLocaleDateString('en-AU') : '')}</span></div></div>`;
  }
  return `<div class="pagehead"><div><div class="eyebrow">Standard operating procedures</div><h1>Do it <span class="accent">right</span></h1><div class="sub">Step-by-step guides for every routine task. Tick steps off as you go.</div></div>
    <button class="btn primary" onclick="KWC.editSop()">${I.plus} New SOP</button></div>
    <div class="split ${s ? 'detail' : ''}"><div class="listcol">${searchBar('Search SOPs…')}${catChips(D.sops)}<div class="list" style="margin-top:10px">${grouped(rows, 'sops', r => stepsOf(r.steps).length + ' steps' + (safeUrl(r.video) ? ' · video' : ''), id)}</div></div>
    <div class="detailcol">${detail}</div></div>`;
}
function editSop(id) {
  const s = D.sops.find(r => r.id === id) || {};
  openModal(`${modalHead(s.id ? 'Edit SOP' : 'New SOP')}<input type="hidden" id="fId" value="${esc(s.id || '')}">
    <div class="field"><label>Title</label><input class="input" id="fTitle" value="${esc(s.title || '')}" placeholder="e.g. Opening the studio"></div>
    <div class="f2"><div class="field"><label>Category</label><input class="input" id="fCat" list="sopCats" value="${esc(s.category || '')}" placeholder="Pick or type a new one"><datalist id="sopCats">${[...new Set(['Front desk', 'Mindbody', 'Client care', 'Sales', 'Cleaning', 'Admin', 'Marketing', ...D.sops.map(r => r.category).filter(Boolean)])].map(c => `<option value="${esc(c)}">`).join('')}</datalist></div>
    <div class="field"><label>Video / Loom link</label><input class="input" id="fVid" value="${esc(s.video || '')}" placeholder="https://www.loom.com/…"></div></div>
    <div class="field"><label>Steps (one per line)</label><textarea class="input" id="fSteps" rows="8" placeholder="Open Mindbody&#10;Go to Reports&#10;…">${esc(s.steps || '')}</textarea></div>
    <div class="field"><label>Notes</label><textarea class="input" id="fNotes" rows="3" placeholder="Tips, links, who to ask…">${esc(s.notes || '')}</textarea></div>
    <label class="row small" style="margin-top:12px;gap:8px"><input type="checkbox" id="fPin" ${bool(s.pinned) ? 'checked' : ''}> Pin to home page</label>
    ${modalFoot('KWC.saveSop()')}`);
}
async function saveSop() {
  const title = $('fTitle').value.trim(); if (!title) return toast('Add a title');
  const row = { id: $('fId').value || undefined, title, category: $('fCat').value.trim(), video: $('fVid').value.trim(), steps: $('fSteps').value, notes: $('fNotes').value, pinned: $('fPin').checked };
  closeModal(); const s = await persist('sops', Object.assign({}, D.sops.find(r => r.id === row.id), row)); go('sops', s.id);
}

/* ================= ACCOUNTS ================= */
const STATUS_PILL = { 'Active': 'ok', 'To confirm': 'warn', 'Needs reset': 'bad', 'Inactive': '' };
function vAccounts(id) {
  const q = norm(S.q);
  const rows = D.accounts.filter(r => !q || norm([r.platform, r.username, r.owner, r.notes, r.url].join(' ')).includes(q)).sort((a, b) => String(a.platform).localeCompare(b.platform));
  const a = D.accounts.find(r => r.id === id);
  const list = rows.length ? rows.map(r => `<a class="item ${r.id === id ? 'active' : ''}" href="#accounts/${encodeURIComponent(r.id)}"><div class="txt"><div class="t">${esc(r.platform)}</div><div class="meta">${esc(r.username || '')}</div></div><span class="pill ${STATUS_PILL[r.status] || ''}">${esc(r.status || '')}</span></a>`).join('') : '<div class="empty small">No accounts yet.</div>';
  let detail = `<div class="card"><h3>How passwords are kept</h3><p class="muted">This page lists every studio login: the website, the username, who owns it and how 2FA works.</p>
    <p class="muted">Passwords are never saved in GitHub. ${API.demo ? 'Once the Google Sheet is connected, passwords' : 'Passwords'} are kept in a hidden tab of the studio's Google Sheet and only show after you enter the <b>admin passcode</b>. For the best protection, keep them in a password manager such as Bitwarden and write "In Bitwarden" in the notes.</p></div>`;
  if (a) {
    const url = safeUrl(a.url), pw = S.secret[a.id];
    detail = `${backBtn('accounts')}<div class="card"><div class="row between"><div><div class="eyebrow">${esc(a.owner || 'Account')}</div><h2>${esc(a.platform)}</h2></div>
      <div class="row"><button class="icon" title="Edit" onclick="KWC.editAccount('${esc(a.id)}')">${I.edit}</button><button class="icon" title="Delete" onclick="KWC.del('accounts','${esc(a.id)}')">${I.trash}</button></div></div>
      <dl class="kv">
        <dt>Status</dt><dd><span class="pill ${STATUS_PILL[a.status] || ''}">${esc(a.status || '–')}</span></dd>
        <dt>Website</dt><dd>${url ? `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(a.url)}</a> <a class="btn sm" href="${esc(url)}" target="_blank" rel="noopener">${I.ext} Open</a>` : '–'}</dd>
        <dt>Username</dt><dd>${a.username ? `<span class="mono">${esc(a.username)}</span><button class="btn sm" onclick="KWC.copyField('${esc(a.id)}','username')">${I.copy} Copy</button>` : '–'}</dd>
        <dt>Password</dt><dd>${pw !== undefined ? (pw ? `<span class="mono">${esc(pw)}</span><button class="btn sm" onclick="KWC.copySecret('${esc(a.id)}')">${I.copy} Copy</button><button class="btn sm" onclick="KWC.hideSecret('${esc(a.id)}')">Hide</button>` : '<span class="muted">Not stored</span>')
          : `<button class="btn sm" onclick="KWC.reveal('${esc(a.id)}')">${I.eye} Reveal</button>`}<button class="btn sm" onclick="KWC.setSecret('${esc(a.id)}')">${I.key} Set</button></dd>
        <dt>2FA / access</dt><dd>${esc(a.twofa || '–')}</dd>
        <dt>Owner</dt><dd>${esc(a.owner || '–')}</dd>
      </dl>
      ${a.notes ? `<div class="lbl" style="margin-top:16px">Notes</div><div class="note" style="margin-top:6px">${linkify(a.notes)}</div>` : ''}</div>`;
  }
  return `<div class="pagehead"><div><div class="eyebrow">Accounts &amp; access</div><h1>Logins <span class="accent">register</span></h1><div class="sub">Every studio platform, who owns it and how to get in.</div></div>
    <button class="btn primary" onclick="KWC.editAccount()">${I.plus} New account</button></div>
    <div class="split ${a ? 'detail' : ''}"><div class="listcol">${searchBar('Search accounts…')}<div class="list" style="margin-top:10px">${list}</div></div><div class="detailcol">${detail}</div></div>`;
}
function editAccount(id) {
  const a = D.accounts.find(r => r.id === id) || {};
  openModal(`${modalHead(a.id ? 'Edit account' : 'New account')}<input type="hidden" id="fId" value="${esc(a.id || '')}">
    <div class="f2"><div class="field"><label>Platform</label><input class="input" id="fPlat" value="${esc(a.platform || '')}" placeholder="e.g. Mindbody"></div>
    <div class="field"><label>Website</label><input class="input" id="fUrl" value="${esc(a.url || '')}" placeholder="mindbodyonline.com"></div>
    <div class="field"><label>Username / email</label><input class="input" id="fUser" value="${esc(a.username || '')}" autocomplete="off"></div>
    <div class="field"><label>Owner</label><input class="input" id="fOwner" value="${esc(a.owner || '')}" placeholder="Studio, manager, etc."></div>
    <div class="field"><label>Status</label><select class="input" id="fStatus">${Object.keys(STATUS_PILL).map(s => `<option ${a.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
    <div class="field"><label>2FA / access</label><input class="input" id="fTwofa" value="${esc(a.twofa || '')}" placeholder="Who holds the authenticator?"></div></div>
    <div class="field"><label>Notes</label><textarea class="input" id="fNotes" rows="3">${esc(a.notes || '')}</textarea></div>
    <div class="small muted" style="margin-top:8px">Set the password from the account page. It's kept separately and needs the admin passcode.</div>
    ${modalFoot('KWC.saveAccount()')}`);
}
async function saveAccount() {
  const platform = $('fPlat').value.trim(); if (!platform) return toast('Add the platform name');
  const row = { id: $('fId').value || undefined, platform, url: $('fUrl').value.trim(), username: $('fUser').value.trim(), owner: $('fOwner').value.trim(), status: $('fStatus').value, twofa: $('fTwofa').value.trim(), notes: $('fNotes').value };
  closeModal(); const s = await persist('accounts', Object.assign({}, D.accounts.find(r => r.id === row.id), row)); go('accounts', s.id);
}
let adminCode = '';
function askAdmin(title, extra) {
  return new Promise(res => {
    openModal(`${modalHead(title)}<p class="muted small">Enter the admin passcode. It's remembered until you close this tab.</p>
      <div class="field"><label>Admin passcode</label><input class="input" type="password" id="fAdmin" value="${esc(adminCode)}"></div>${extra || ''}
      <div class="row" style="justify-content:flex-end;margin-top:18px"><button class="btn" id="aNo">Cancel</button><button class="btn primary" id="aYes">Continue</button></div>`);
    $('aNo').onclick = () => { closeModal(); res(null); };
    $('aYes').onclick = () => { const v = { admin: $('fAdmin').value, pw: $('fPw') ? $('fPw').value : '' }; closeModal(); res(v); };
  });
}
async function reveal(id) {
  if (API.demo) return toast('Connect the Google Sheet to store passwords');
  const v = adminCode ? { admin: adminCode } : await askAdmin('Reveal password'); if (!v) return;
  try { S.secret[id] = await API.reveal(id, v.admin) || ''; adminCode = v.admin; render(); }
  catch (e) { if (e.code === 'ADMIN') adminCode = ''; handleErr(e); }
}
async function setSecret(id) {
  if (API.demo) return toast('Connect the Google Sheet to store passwords');
  const v = await askAdmin('Set password', `<div class="field"><label>New password (leave empty to remove)</label><input class="input" type="password" id="fPw" autocomplete="new-password"></div>`); if (!v) return;
  try { await API.setSecret(id, v.pw, v.admin); adminCode = v.admin; S.secret[id] = v.pw; toast(v.pw ? 'Password saved' : 'Password removed'); render(); }
  catch (e) { if (e.code === 'ADMIN') adminCode = ''; handleErr(e); }
}
// Hide revealed passwords after 60 seconds.
setInterval(() => { if (Object.keys(S.secret).length && route().view === 'accounts') { const t = Date.now(); if (!S._secretAt) S._secretAt = t; if (t - S._secretAt > 60000) { S.secret = {}; S._secretAt = 0; render(); } } else S._secretAt = 0; }, 5000);

/* ================= SOD / EOD ================= */
const STATUSES = ['No Action', 'In Progress', 'Completed'];
const PRI = ['High', 'Medium', 'Low'];
const DEFAULT_TPL = {
  SOD: 'Good morning {Manager}! 🌿\n\nHere\'s my Start of Day (SOD) for {Date}.\n\n🌅 TODAY\'S FOCUS\n\n{Tasks}\n\nPlease let me know if there are any other priorities you\'d like me to focus on today.\n\nHave a great day! 😊\n{Name}',
  EOD: 'Hi {Manager},\n\n🌙 EOD — {Date}\n\n✅ DONE\n\n{Done}\n\n🔄 IN PROGRESS / STILL TO DO\n\n{Open}\n\nPlease let me know if there are any other priorities you\'d like me to focus on.\n\nHave a great evening! 😊\n{Name}',
};
function tpl(type) { try { return localStorage.getItem('kwc.tpl.' + type) || DEFAULT_TPL[type]; } catch (e) { return DEFAULT_TPL[type]; } }
const dayTasks = d => D.tasks.filter(t => t.date === d).sort((a, b) => PRI.indexOf(a.priority) - PRI.indexOf(b.priority) || String(a.created).localeCompare(b.created));

function vDay() {
  const d = S.day;
  const tabs = [['tasks', 'Tasks'], ['messages', 'SOD & EOD'], ['tracker', 'Tracker']];
  const head = `<div class="pagehead"><div><div class="eyebrow">Start &amp; end of day</div><h1>Daily <span class="accent">tracker</span></h1><div class="sub">${esc(fmtLong(d))}${d === today() ? ' · today' : ''}</div></div>
    <div class="row"><button class="btn sm" onclick="KWC.shiftDay(-1)">‹</button><input type="date" class="input" style="width:auto" value="${d}" onchange="KWC.setDay(this.value)"><button class="btn sm" onclick="KWC.shiftDay(1)">›</button>${d !== today() ? '<button class="btn sm" onclick="KWC.setDay()">Today</button>' : ''}</div></div>
    <div class="chips" style="margin-bottom:16px">${tabs.map(([k, l]) => `<button class="chip ${S.dayTab === k ? 'active' : ''}" onclick="KWC.dayTab('${k}')">${l}</button>`).join('')}</div>`;
  return head + ({ tasks: vTasks, messages: vMessages, tracker: vTracker }[S.dayTab] || vTasks)();
}
function afterDay() { if (S.dayTab === 'messages' && $('msgOut') && !$('msgOut').value) { const l = D.daylog.filter(x => x.date === S.day).sort((a, b) => String(b.sentAt).localeCompare(a.sentAt))[0]; if (l) { $('msgOut').value = l.message; S.msgType = l.type; } } }

function vTasks() {
  const d = S.day, t = today();
  let rows, title;
  if (S.taskFilter === 'overdue') { rows = D.tasks.filter(x => x.date < t && x.status !== 'Completed').sort((a, b) => a.date.localeCompare(b.date)); title = 'Overdue (unfinished from earlier days)'; }
  else if (S.taskFilter === 'open') { rows = D.tasks.filter(x => x.status !== 'Completed').sort((a, b) => a.date.localeCompare(b.date)); title = 'All open tasks'; }
  else { rows = dayTasks(d); title = 'Tasks for ' + fmtDate(d); }
  const all = dayTasks(d), done = all.filter(x => x.status === 'Completed').length, prog = all.filter(x => x.status === 'In Progress').length;
  const prevOpen = D.tasks.filter(x => x.date < d && x.status !== 'Completed').length;
  return `<div class="grid g4">
      <div class="card stat"><div class="lbl">Tasks</div><div class="n">${all.length}</div><div class="small muted">for this day</div></div>
      <div class="card stat"><div class="lbl">Completed</div><div class="n">${done}</div><div class="bar"><i style="width:${all.length ? Math.round(done / all.length * 100) : 0}%"></i></div></div>
      <div class="card stat"><div class="lbl">In progress</div><div class="n">${prog}</div><div class="small muted">${all.length - done - prog} not started</div></div>
      <div class="card stat"><div class="lbl">Carried over</div><div class="n">${prevOpen}</div>${prevOpen ? `<button class="btn sm" onclick="KWC.carryOver()">Move to ${esc(fmtDate(d))}</button>` : '<div class="small muted">nothing overdue</div>'}</div>
    </div>
    <div class="card mt"><h3>Add a task</h3>
      <div class="grid" style="grid-template-columns:2fr 1fr 1fr;margin-top:12px">
        <input class="input" id="tTitle" placeholder="What needs doing?" onkeydown="if(event.key==='Enter')KWC.addTask()">
        <select class="input" id="tPri">${PRI.map(p => `<option ${p === 'Medium' ? 'selected' : ''}>${p}</option>`).join('')}</select>
        <input class="input" type="date" id="tDate" value="${d}">
      </div>
      <input class="input" id="tNotes" placeholder="Notes (optional)" style="margin-top:10px">
      <details style="margin-top:10px"><summary class="small muted" style="cursor:pointer">Repeat on several days</summary>
        <div class="row small" style="margin-top:8px">Until <input type="date" class="input" id="tUntil" style="width:auto">
          ${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((n, i) => `<label class="row" style="gap:4px"><input type="checkbox" class="tDow" value="${i}" ${i > 0 && i < 6 ? 'checked' : ''}>${n}</label>`).join('')}</div></details>
      <div class="row" style="margin-top:12px"><button class="btn primary" onclick="KWC.addTask()">${I.plus} Add task</button><button class="btn" onclick="KWC.pasteTasks()">Paste a list</button></div>
    </div>
    <div class="card mt"><div class="row between"><h3>${esc(title)}</h3>
      <div class="chips">${[['day', 'This day'], ['overdue', 'Overdue'], ['open', 'All open']].map(([k, l]) => `<button class="chip ${S.taskFilter === k ? 'active' : ''}" onclick="KWC.taskFilter('${k}')">${l}</button>`).join('')}</div></div>
      <div class="scroll" style="margin-top:10px"><table style="min-width:760px"><thead><tr><th style="width:40px"></th><th>Task</th>${S.taskFilter !== 'day' ? '<th>Date</th>' : ''}<th>Priority</th><th>Status</th><th style="width:32%">Notes</th><th></th></tr></thead><tbody>
      ${rows.length ? rows.map(x => `<tr class="${x.status === 'Completed' ? 'tdone' : ''}">
        <td><input type="checkbox" ${x.status === 'Completed' ? 'checked' : ''} onchange="KWC.setTask('${esc(x.id)}','status',this.checked?'Completed':'No Action')" style="width:18px;height:18px;accent-color:var(--wine)"></td>
        <td class="tname"><b>${esc(x.title)}</b></td>
        ${S.taskFilter !== 'day' ? `<td class="small">${esc(fmtDate(x.date))}</td>` : ''}
        <td><span class="pill ${x.priority === 'High' ? 'wine' : ''}">${esc(x.priority || 'Medium')}</span></td>
        <td><select class="input" onchange="KWC.setTask('${esc(x.id)}','status',this.value)">${STATUSES.map(s => `<option ${x.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select></td>
        <td><textarea class="input" rows="1" onchange="KWC.setTask('${esc(x.id)}','notes',this.value)" placeholder="Add a note…">${esc(x.notes || '')}</textarea></td>
        <td><button class="icon" title="Delete" onclick="KWC.del('tasks','${esc(x.id)}')">${I.trash}</button></td></tr>`).join('') : `<tr><td colspan="7"><div class="empty">No tasks here yet.</div></td></tr>`}
      </tbody></table></div></div>`;
}
async function addTask() {
  const title = $('tTitle').value.trim(); if (!title) return toast('Type a task first');
  const base = { title, priority: $('tPri').value, notes: $('tNotes').value.trim(), status: 'No Action' };
  const start = $('tDate').value || S.day, until = $('tUntil').value;
  const dates = [];
  if (until && until > start) {
    const dows = [...document.querySelectorAll('.tDow:checked')].map(c => Number(c.value));
    for (let d = start; d <= until && dates.length < 120; d = addDays(d, 1)) if (dows.includes(parseYmd(d).getUTCDay())) dates.push(d);
  } else dates.push(start);
  if (!dates.length) return toast('No matching days in that range');
  const saved = await API.saveMany('tasks', dates.map(date => Object.assign({ date }, base))).catch(handleErr);
  if (saved) { D.tasks.push(...saved); toast(dates.length > 1 ? `Added on ${dates.length} days` : 'Task added'); render(); setTimeout(() => $('tTitle') && $('tTitle').focus(), 20); }
}
function pasteTasks() {
  openModal(`${modalHead('Paste a list of tasks')}<p class="muted small">Paste your SOD or any list. Each line that looks like a task (☐, •, -, 1.) becomes a task for ${esc(fmtDate(S.day))}. Lines under a "done" heading are marked completed.</p>
    <textarea class="input" id="fPaste" rows="12"></textarea>${modalFoot('KWC.importPaste()', 'Add tasks')}`);
}
function parseList(text) {
  const out = []; let mode = 'No Action';
  String(text).split('\n').forEach(raw => {
    const l = raw.trim(); if (!l) return;
    const head = l.replace(/[^\p{L}\s]/gu, '').trim().toLowerCase();
    if (/^(done|completed|accomplished)\b/.test(head) && l.length < 40) { mode = 'Completed'; return; }
    if (/^(still to (be )?do(ne)?|in progress|pending|to do|outstanding|not done)/.test(head) && l.length < 60) { mode = 'In Progress'; return; }
    if (/^(today'?s focus|focus)/.test(head) && l.length < 40) { mode = 'No Action'; return; }
    const m = l.match(/^(?:[☐☑✅✔✓•●▪◦*-]|\d{1,2}[.)])\s*(.+)$/u);
    if (m) { const done = /^[☑✅✔✓]/u.test(l); out.push({ title: m[1].trim(), status: done ? 'Completed' : mode }); }
  });
  return out;
}
async function importPaste() {
  const items = parseList($('fPaste').value); closeModal();
  if (!items.length) return toast('No task lines found');
  const existing = dayTasks(S.day), updates = [], adds = [];
  items.forEach(it => { const ex = existing.find(e => norm(e.title) === norm(it.title)); if (ex) { if (ex.status !== it.status && it.status !== 'No Action') updates.push(Object.assign({}, ex, { status: it.status })); } else adds.push({ date: S.day, title: it.title, status: it.status, priority: 'Medium', notes: '' }); });
  const saved = await API.saveMany('tasks', [...updates, ...adds]).catch(handleErr); if (!saved) return;
  saved.forEach(r => { const i = D.tasks.findIndex(t => t.id === r.id); if (i >= 0) D.tasks[i] = r; else D.tasks.push(r); });
  toast(`${adds.length} added, ${updates.length} updated`); render();
}
async function setTask(id, field, value) {
  const t = D.tasks.find(x => x.id === id); if (!t) return;
  t[field] = value; if (field === 'status') render();
  await persist('tasks', t).catch(() => {});
}
async function carryOver() {
  const list = D.tasks.filter(x => x.date < S.day && x.status !== 'Completed');
  if (!(await confirmBox('Carry over tasks', `Move ${list.length} unfinished task${list.length === 1 ? '' : 's'} to ${fmtDate(S.day)}?`, 'Move'))) return;
  const moved = list.map(x => Object.assign({}, x, { notes: (x.notes ? x.notes + '\n' : '') + 'Carried over from ' + fmtDate(x.date), date: S.day }));
  const saved = await API.saveMany('tasks', moved).catch(handleErr); if (!saved) return;
  saved.forEach(r => { const i = D.tasks.findIndex(t => t.id === r.id); if (i >= 0) D.tasks[i] = r; }); render();
}

function buildMsg(type) {
  const ts = dayTasks(S.day);
  const line = (t, mark) => `${mark} ${t.title}${t.notes && type === 'EOD' ? ' (' + t.notes.split('\n')[0] + ')' : ''}`;
  const vars = {
    Manager: CFG.MANAGER_NAME || 'Team', Name: CFG.MY_NAME || '', Date: fmtLong(S.day),
    Tasks: ts.length ? ts.map(t => line(t, '☐')).join('\n') : '☐ ',
    Done: ts.filter(t => t.status === 'Completed').map(t => line(t, '•')).join('\n') || '• ',
    Open: ts.filter(t => t.status !== 'Completed').map(t => line(t, '•') + (t.status === 'In Progress' ? ' (in progress)' : '')).join('\n') || '• All done for today',
  };
  return tpl(type).replace(/\{(\w+)\}/g, (m, k) => vars[k] !== undefined ? vars[k] : m);
}
function vMessages() {
  const logs = D.daylog.filter(l => l.date === S.day).sort((a, b) => String(a.sentAt).localeCompare(b.sentAt));
  return `<div class="grid" style="grid-template-columns:minmax(0,2fr) minmax(0,1fr)">
    <div class="card"><div class="row between"><h3>Write your message</h3><span class="small muted">${dayTasks(S.day).length} tasks on this day</span></div>
      <div class="row" style="margin:12px 0"><button class="btn primary" onclick="KWC.gen('SOD')">Generate SOD</button><button class="btn primary" onclick="KWC.gen('EOD')">Generate EOD</button>
      <button class="btn" onclick="KWC.copyMsg()">${I.copy} Copy</button><button class="btn tan" onclick="KWC.logMsg()">Mark as sent</button></div>
      <textarea class="input" id="msgOut" rows="18" style="background:var(--noteBg);border-color:var(--noteLine);line-height:1.65" placeholder="Generate a SOD or EOD from your tasks, edit it here, then copy it and mark it as sent."></textarea></div>
    <div><div class="card"><h3>Sent on this day</h3>
      ${logs.length ? logs.map(l => `<div style="padding:10px 0;border-top:1px solid var(--line)"><div class="row between"><b>${esc(l.type)}</b><span class="small muted">${esc(fmtTime(l.sentAt))}</span></div>
        <div class="row" style="margin-top:6px"><button class="btn sm" onclick="KWC.loadLog('${esc(l.id)}')">Open</button><button class="btn sm danger" onclick="KWC.del('daylog','${esc(l.id)}')">Delete</button></div></div>`).join('') : '<p class="muted small">Nothing sent yet. "Mark as sent" saves the message here and on the tracker.</p>'}</div>
      <div class="card mt"><h3>Templates</h3><p class="muted small">Change the wording of your SOD and EOD. Placeholders: {Manager}, {Name}, {Date}, {Tasks}, {Done}, {Open}.</p>
        <div class="row"><button class="btn sm" onclick="KWC.editTpl('SOD')">Edit SOD</button><button class="btn sm" onclick="KWC.editTpl('EOD')">Edit EOD</button></div></div></div></div>`;
}
function gen(type) { S.msgType = type; $('msgOut').value = buildMsg(type); toast(type + ' ready. Edit it if you like, then copy.'); }
async function logMsg() {
  const message = $('msgOut').value.trim(); if (!message) return toast('Generate or write a message first');
  const type = S.msgType || (/\bEOD\b/.test(message) ? 'EOD' : 'SOD');
  const ex = D.daylog.find(l => l.date === S.day && l.type === type);
  if (ex && !(await confirmBox(`Replace the saved ${type}?`, `There's already a ${type} saved for ${fmtDate(S.day)}. Replace it with this one?`, 'Replace'))) return;
  await persist('daylog', Object.assign({}, ex || {}, { date: S.day, type, message, sentAt: new Date().toISOString() }));
  toast(type + ' saved to the tracker'); const keep = message; render(); $('msgOut').value = keep;
}
function editTpl(type) {
  openModal(`${modalHead(type + ' template')}<textarea class="input" id="fTpl" rows="16">${esc(tpl(type))}</textarea>
    <div class="row between" style="margin-top:16px"><button class="btn" onclick="KWC.resetTpl('${type}')">Reset to default</button><div class="row"><button class="btn" onclick="KWC.closeModal()">Cancel</button><button class="btn primary" onclick="KWC.saveTpl('${type}')">Save</button></div></div>`);
}

function vTracker() {
  const [y, m] = S.month.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1)), days = new Date(Date.UTC(y, m, 0)).getUTCDate(), pad = first.getUTCDay();
  const label = first.toLocaleDateString('en-AU', { timeZone: 'UTC', month: 'long', year: 'numeric' });
  let cells = '';
  for (let i = 0; i < pad; i++) cells += '<div class="cell empty"></div>';
  let mDone = 0, mAll = 0, mSod = 0, mEod = 0;
  for (let n = 1; n <= days; n++) {
    const d = `${S.month}-${String(n).padStart(2, '0')}`, ts = D.tasks.filter(t => t.date === d), logs = D.daylog.filter(l => l.date === d);
    const c = ts.filter(t => t.status === 'Completed').length, p = ts.filter(t => t.status === 'In Progress').length, na = ts.length - c - p;
    const se = (logs.some(l => l.type === 'SOD') ? 'S' : '') + (logs.some(l => l.type === 'EOD') ? 'E' : '');
    mDone += c; mAll += ts.length; if (se.includes('S')) mSod++; if (se.includes('E')) mEod++;
    cells += `<button class="cell ${d === today() ? 'today' : ''} ${d === S.trkSel ? 'sel' : ''}" onclick="KWC.trkPick('${d}')"><span class="dn">${n}</span>${se ? `<span class="se">${se}</span>` : ''}
      <span class="bd">${c ? `<span class="b c">${c}</span>` : ''}${p ? `<span class="b p">${p}</span>` : ''}${na ? `<span class="b n">${na}</span>` : ''}</span></button>`;
  }
  let panel = '';
  if (S.trkSel) {
    const ts = dayTasks(S.trkSel), logs = D.daylog.filter(l => l.date === S.trkSel);
    panel = `<div class="card mt"><div class="row between"><h3>${esc(fmtLong(S.trkSel))}</h3><button class="btn sm" onclick="KWC.setDay('${S.trkSel}');KWC.dayTab('tasks')">Open this day</button></div>
      ${ts.length ? `<table style="margin-top:10px"><thead><tr><th>Task</th><th>Status</th><th>Notes</th></tr></thead><tbody>${ts.map(t => `<tr><td>${esc(t.title)}</td><td><span class="pill ${t.status === 'Completed' ? 'ok' : t.status === 'In Progress' ? 'warn' : ''}">${esc(t.status)}</span></td><td class="small">${linkify(t.notes || '')}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">No tasks on this day.</p>'}
      ${logs.map(l => `<details style="margin-top:10px"><summary style="cursor:pointer;font-weight:700">${esc(l.type)} sent at ${esc(fmtTime(l.sentAt))}</summary><div class="note" style="margin-top:8px">${esc(l.message)}</div></details>`).join('')}</div>`;
  }
  return `<div class="grid g4">
      <div class="card stat"><div class="lbl">Tasks this month</div><div class="n">${mAll}</div></div>
      <div class="card stat"><div class="lbl">Completed</div><div class="n">${mAll ? Math.round(mDone / mAll * 100) : 0}%</div><div class="bar"><i style="width:${mAll ? Math.round(mDone / mAll * 100) : 0}%"></i></div></div>
      <div class="card stat"><div class="lbl">SODs sent</div><div class="n">${mSod}</div></div>
      <div class="card stat"><div class="lbl">EODs sent</div><div class="n">${mEod}</div></div></div>
    <div class="card mt"><div class="calnav"><button class="btn sm" onclick="KWC.month(-1)">‹</button><b>${esc(label)}</b><button class="btn sm" onclick="KWC.month(1)">›</button></div>
      <div class="dow">${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(x => `<div>${x}</div>`).join('')}</div><div class="cal">${cells}</div>
      <div class="row small muted" style="justify-content:center;margin-top:12px;gap:14px"><span><span class="b c">n</span> Completed</span><span><span class="b p">n</span> In progress</span><span><span class="b n">n</span> Not started</span><span><b style="color:var(--wine)">S / E</b> SOD / EOD sent</span></div></div>${panel}`;
}

/* ================= actions exposed to the page ================= */
window.KWC = {
  closeModal, reload: () => load(true).then(() => toast('Up to date')),
  logout() { API.logout(); boot(); },
  search(v) { S.q = v; const pos = $('q').selectionStart; render(); const q = $('q'); if (q) { q.focus(); q.setSelectionRange(pos, pos); } },
  cat(c) { S.cat = c; render(); },
  kbTab(t) { S.kbTab = t; S.q = ''; go('kb'); },
  editArticle, saveArticle, editReply, saveReply, editSop, saveSop, editAccount, saveAccount,
  async del(table, id) {
    const names = { kb: 'article', replies: 'saved reply', sops: 'SOP', accounts: 'account', tasks: 'task', daylog: 'saved message' };
    const r = D[table].find(x => x.id === id); if (!r) return;
    if (!(await confirmBox('Delete ' + names[table] + '?', `"${r.title || r.name || r.platform || r.type}" will be removed for everyone.`))) return;
    await destroy(table, id).catch(() => {});
    if (route().id === id) go(route().view); else render();
  },
  async togglePin(table, id) { const r = D[table].find(x => x.id === id); r.pinned = !bool(r.pinned); render(); await persist(table, r).catch(() => {}); },
  step(id, i) { const d = S.stepsDone[id] = S.stepsDone[id] || {}; d[i] = !d[i]; render(); },
  resetSteps(id) { S.stepsDone[id] = {}; render(); },
  copySop(id) { const s = D.sops.find(x => x.id === id); copyText(s.title + '\n\n' + stepsOf(s.steps).map((t, i) => `${i + 1}. ${t}`).join('\n'), 'Steps'); },
  setFill(id, k, v) { (S.fill[id] = S.fill[id] || {})[k] = v; updatePreview(); },
  clearFill(id) { S.fill[id] = {}; render(); },
  copyReply(id) { const r = D.replies.find(x => x.id === id); const txt = fillText(r.body, S.fill[id] || {}); if (/\{[^}]+\}/.test(txt) && !confirm('Some fill-in boxes are still empty. Copy anyway?')) return; copyText(txt, 'Reply'); },
  copyField(id, f) { const a = D.accounts.find(x => x.id === id); copyText(a[f], 'Username'); },
  reveal, setSecret, copySecret(id) { copyText(S.secret[id], 'Password'); }, hideSecret(id) { delete S.secret[id]; render(); },
  dayTab(t) { S.dayTab = t; if (route().view === 'day') render(); },
  taskFilter(f) { S.taskFilter = f; if (route().view === 'day') render(); },
  setDay(d) { S.day = d || today(); S.taskFilter = 'day'; S.month = S.day.slice(0, 7); render(); },
  shiftDay(n) { KWC.setDay(addDays(S.day, n)); },
  addTask, pasteTasks, importPaste, setTask, carryOver,
  gen, logMsg, copyMsg() { const v = $('msgOut').value; if (!v.trim()) return toast('Nothing to copy yet'); copyText(v, 'Message'); },
  loadLog(id) { const l = D.daylog.find(x => x.id === id); S.msgType = l.type; $('msgOut').value = l.message; },
  editTpl, saveTpl(type) { localStorage.setItem('kwc.tpl.' + type, $('fTpl').value); closeModal(); toast('Template saved on this device'); },
  resetTpl(type) { localStorage.removeItem('kwc.tpl.' + type); closeModal(); toast('Template reset'); },
  month(n) { const [y, m] = S.month.split('-').map(Number); const d = new Date(Date.UTC(y, m - 1 + n, 1)); S.month = d.toISOString().slice(0, 7); S.trkSel = null; render(); },
  trkPick(d) { S.trkSel = S.trkSel === d ? null : d; render(); },
};

/* ================= boot ================= */
async function load(force) {
  const data = await API.loadAll();
  API.tables.forEach(t => D[t] = (data[t] || []).map(r => { if (r.date) r.date = String(r.date).slice(0, 10); return r; }));
  S.loaded = true; if (force) render();
}
async function boot() {
  if (!API.hasSession()) return vLogin();
  $('root').innerHTML = '<div class="login"><div class="box"><div class="eyebrow">Loading</div><h1>KWC <span class="accent">Hub</span></h1></div></div>';
  try { await load(); } catch (e) { if (e.code === 'AUTH') { API.logout(); return vLogin('Passcode no longer valid'); } $('root').innerHTML = `<div class="login"><div class="box"><h1>Can't connect</h1><p class="muted">${esc(e.message)}</p><button class="btn primary" onclick="location.reload()">Try again</button></div></div>`; return; }
  shell(); render();
}
boot();
})();
