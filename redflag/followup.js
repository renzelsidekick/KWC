/* =====================================================
   Follow-ups and message templates for the red flag report.
   • Per client, per week: SMS sent / Email sent / Called (each dated),
     an outcome and a note. Saved in this browser only.
   • SMS and email templates, filled in from each client's details in the
     imported Excel, ready to copy into Mindbody messenger.
   Loaded before redflag.js; uses its helpers at run time.
   ===================================================== */
'use strict';

const TKEY = 'kwc_rf_templates_v1';
const CH = {
  sms: { label: 'SMS sent', verb: 'SMS', icon: 'sms' },
  email: { label: 'Email sent', verb: 'Email', icon: 'mail' },
  call: { label: 'Called', verb: 'Call', icon: 'phone' },
};
const OUTCOMES = ['', 'No reply yet', 'Replied', 'Booked back in', 'Away, injured or on hold', 'Wants to cancel'];
const GOOD = ['Replied', 'Booked back in'];
const FOR = { away: 'Still no visit', none: 'No visit in 12 months', repeat: 'Flagged 2+ weeks in a row', back: 'Came back this week', any: 'Anyone' };

/* ---------- default templates ---------- */
const DEFAULT_TPL = [
  { id: 'sms-away', ch: 'sms', for: 'away', name: 'Missed you', body:
    "Hi {first}! It's {sender} from Kilmore Wellness Centre 😊 We haven't seen you since {lastvisit} and just wanted to check in. Is everything okay? If you'd like a hand booking your next {class} class, just reply here and I'll sort it for you." },
  { id: 'sms-repeat', ch: 'sms', for: 'repeat', name: 'Second check-in', body:
    "Hi {first}, {sender} from KWC again 👋 It's been {timeaway} since your last visit, so I wanted to check in. Is there anything that would make it easier to get to class, like a different time or class type? Happy to help you book in." },
  { id: 'sms-none', ch: 'sms', for: 'none', name: "We'd love to see you back", body:
    "Hi {first}, it's {sender} from Kilmore Wellness Centre. Your {pricing} is still active and we'd love to see you back in the studio! Reply here and I'll help you find a class time that suits your week." },
  { id: 'sms-back', ch: 'sms', for: 'back', name: 'Welcome back', body:
    "Hi {first}, it was so lovely to see you back at KWC this week! 🙌 Let me know if you need a hand booking your next class. {sender}" },
  { id: 'email-away', ch: 'email', for: 'away', name: 'Checking in', subject: "We've missed you at KWC, {first}", body:
    "Hi {first},\n\nI hope you're well! I noticed we haven't seen you in the studio since {lastvisit}, so I wanted to check in.\n\nYour {pricing} is active, and we'd love to see you back for your next {class} class. If your routine has changed, just reply and let me know what times suit you and I'll help you book in.\n\nIf anything is getting in the way, like an injury, a busy patch or a change in plans, let us know. We're always happy to help.\n\nSee you soon,\n{sender}\nKilmore Wellness Centre" },
  { id: 'email-none', ch: 'email', for: 'none', name: "We'd love to have you back", subject: '{first}, your KWC membership is waiting for you', body:
    "Hi {first},\n\nIt's {sender} from Kilmore Wellness Centre. Your {pricing} is still active, but we haven't seen you for a while and we'd love to welcome you back.\n\nIf you're not sure where to start, reply to this email and I'll help you pick a class and time that fit your week.\n\nWarm regards,\n{sender}\nKilmore Wellness Centre" },
];
function tplStore() {
  const t = readJSON(TKEY, null);
  return t && Array.isArray(t.list) ? t : { sender: 'Renzel', list: JSON.parse(JSON.stringify(DEFAULT_TPL)) };
}
function saveTplStore(t) { writeJSON(TKEY, t); }
const situation = c => c.status === 'back' ? 'back' : c.status === 'none' ? 'none' : c.streak > 1 ? 'repeat' : 'away';
function tplsFor(c, ch) {
  const sit = situation(c), rank = t => t.for === sit ? 0 : (t.for === 'away' && sit === 'repeat') || (t.for === 'repeat' && sit === 'away') ? 1 : t.for === 'any' ? 2 : 3;
  return tplStore().list.filter(t => t.ch === ch).sort((a, b) => rank(a) - rank(b));
}

/* ---------- placeholders, filled from the client's row in the Excel ---------- */
const PH = [
  ['first', 'First name', c => { const f = (c.name.split(/\s+/)[0] || ''); return f.charAt(0).toUpperCase() + f.slice(1).toLowerCase(); }],
  ['name', 'Full name', c => c.name],
  ['membership', 'Membership group', c => c.groups[0] || 'membership'],
  ['pricing', 'Pricing option', c => c.options[0] || c.lastOpt || 'membership'],
  ['lastvisit', 'Last visit date', c => c.lastVisit ? fmt(c.lastVisit, { noYear: c.lastVisit.slice(0, 4) === today().slice(0, 4) }) : 'a while'],
  ['timeaway', 'Time since last visit', c => timeAway(c)],
  ['class', 'Last class type', c => c.cat || ''],
  ['visits', 'Visits in 12 months', c => String(c.visits || 0)],
  ['expiry', 'Pricing option expiry', c => c.expiry ? fmt(c.expiry) : ''],
  ['sender', 'Your name', () => tplStore().sender || 'the KWC team'],
];
function timeAway(c) {
  if (!c.lastVisit) return 'a while';
  const d = diffDays(c.lastVisit, today());
  return d < 14 ? 'over a week' : d < 28 ? 'a couple of weeks' : d < 45 ? 'about a month' : d < 75 ? 'over a month' : d < 120 ? 'a few months' : 'quite a while';
}
function fill(text, c) {
  const v = Object.fromEntries(PH.map(([k, , f]) => [k, f(c)]));
  return String(text || '').replace(/\{(\w+)\}/g, (m, k) => k in v ? v[k] : m)
    .replace(/[ \t]{2,}/g, ' ').replace(/ ([,.!?])/g, '$1');
}

/* ---------- follow-up state ---------- */
const contacted = c => { const f = fu(c); return !!(f.sms || f.email || f.call || f.done); };
function lastContact(c) {
  for (const w of weeks().filter(w => w < S.week)) {
    const f = (S.follow[w] || {})[c.key];
    if (f && (f.sms || f.email || f.call)) return { w, f };
  }
  return null;
}
function rerender(k) { const open = $('#drawer').classList.contains('on'); const y = $('#drawer').scrollTop; render(); if (open && k) { openClient(k); $('#drawer').scrollTop = y; } }
function toggleCh(k, ch) {
  const c = findClient(k); if (!c) return;
  const on = !fu(c)[ch];
  setFu(c, { [ch]: on ? new Date().toISOString() : null });
  toast(on ? CH[ch].label + ' for ' + c.name : CH[ch].label + ' cleared');
  rerender(k);
}
function setOutcome(k, v) { const c = findClient(k); if (c) { setFu(c, { outcome: v }); rerender(k); } }
const shortDate = iso => { const d = new Date(iso); return d.getDate() + ' ' + MON[d.getMonth()]; };
function chChips(c, small) {
  const f = fu(c);
  return Object.entries(CH).map(([ch, d]) => `<button class="ch ${f[ch] ? 'on' : ''} ${small ? 'sm' : ''}" onclick="event.stopPropagation();toggleCh('${esc(c.key)}','${ch}')" data-tip="${f[ch] ? esc(d.label + ' ' + shortDate(f[ch])) + '. Click to clear.' : 'Mark ' + d.label.toLowerCase()}">${ICON[d.icon]}${small ? '' : `<span>${f[ch] ? esc(d.label) + ' · ' + shortDate(f[ch]) : esc(d.verb)}</span>`}</button>`).join('');
}

/* ---------- copying ---------- */
function copyMsg(text, k, ch) {
  navigator.clipboard.writeText(text).then(() => {
    const c = k && findClient(k);
    if (c && ch && !fu(c)[ch]) { setFu(c, { [ch]: new Date().toISOString() }); toast('Copied and marked as ' + CH[ch].label + ' for ' + c.name); rerender(k); }
    else toast('Copied to clipboard. Paste it into Mindbody.');
  }, () => toast('Could not copy. Select the text and copy it by hand.'));
}
function copyFromBox(id, k, ch) { copyMsg(document.getElementById(id).value, k, ch); }

/* ---------- panels inside the client drawer ---------- */
function followPanel(c) {
  const f = fu(c), lc = lastContact(c);
  return `<div class="d-sec" style="margin-top:0"><h4>Follow-up · ${esc(weekLabel(current().week))}</h4>
    <div class="chs">${chChips(c)}</div>
    <div class="row2 mt"><span class="small muted">Outcome</span>
      <select class="select" onchange="setOutcome('${esc(c.key)}',this.value)">${OUTCOMES.map(o => `<option value="${esc(o)}" ${o === (f.outcome || '') ? 'selected' : ''}>${esc(o || 'Not recorded')}</option>`).join('')}</select></div>
    <textarea class="note mt" placeholder="Notes, e.g. left a voicemail, injured, on holiday until…" oninput="saveNote('${esc(c.key)}',this.value)">${esc(f.note || '')}</textarea>
    <div class="small muted" style="margin-top:6px">${lc ? `Last contacted the week of ${fmt(lc.w, { noYear: true })}: ${Object.keys(CH).filter(ch => lc.f[ch]).map(ch => CH[ch].label.toLowerCase()).join(', ')}${lc.f.outcome ? ' · ' + esc(lc.f.outcome) : ''}. ` : ''}Saved in this browser only${f.at ? ' · last change ' + new Date(f.at).toLocaleString('en-AU', { dateStyle: 'medium', timeStyle: 'short' }) : ''}</div>
  </div>`;
}
function templatePanel(c) {
  S.tplPick = S.tplPick || {};
  const ch = S.tplCh || 'sms', list = tplsFor(c, ch);
  const pickId = S.tplPick[c.key + ch], t = list.find(x => x.id === pickId) || list[0];
  const missing = ch === 'sms' ? !c.phone : !c.email;
  const body = t ? fill(t.body, c) : '';
  const seg = Math.max(1, Math.ceil([...body].length / 160));
  return `<div class="d-sec"><h4>Message templates</h4>
    <div class="row2"><div class="seg">${['sms', 'email'].map(x => `<button class="${x === ch ? 'on' : ''}" onclick="S.tplCh='${x}';rerender('${esc(c.key)}')">${x === 'sms' ? 'SMS' : 'Email'}</button>`).join('')}</div>
      ${list.length ? `<select class="select" style="flex:1" onchange="S.tplPick['${esc(c.key)}${ch}']=this.value;rerender('${esc(c.key)}')">${list.map(x => `<option value="${esc(x.id)}" ${t && x.id === t.id ? 'selected' : ''}>${esc(x.name)} · ${esc(FOR[x.for] || '')}</option>`).join('')}</select>` : ''}</div>
    ${!t ? `<p class="muted small">No ${ch === 'sms' ? 'SMS' : 'email'} templates yet. <a href="#/templates">Add one</a>.</p>` : `
      ${missing ? `<div class="warn-box">No ${ch === 'sms' ? 'phone number' : 'email'} for ${esc(c.name)} in the Excel.</div>` : ''}
      ${ch === 'email' ? `<div class="row2 mt"><input class="input" id="tplSubj" style="flex:1" value="${esc(fill(t.subject, c))}"><button class="btn sm" onclick="copyFromBox('tplSubj')">${ICON.copy} Subject</button></div>` : ''}
      <textarea class="note mt msg" id="tplBody" rows="${ch === 'email' ? 12 : 6}">${esc(body)}</textarea>
      <div class="row2" style="justify-content:space-between;margin-top:8px">
        <span class="small muted">${ch === 'sms' ? `${[...body].length} characters · ${seg} SMS` : 'Filled in from their details. Edit before copying if you like.'}</span>
        <span class="row2"><button class="btn sm" onclick="copyFromBox('tplBody')">${ICON.copy} Copy</button>
        <button class="btn sm navy" onclick="copyFromBox('tplBody','${esc(c.key)}','${ch}')">${ICON.copy} Copy & mark ${ch === 'sms' ? 'SMS' : 'email'} sent</button></span>
      </div>`}
    <div class="small muted" style="margin-top:8px"><a href="#/templates">Edit templates</a></div>
  </div>`;
}

/* ---------- Follow-ups page ---------- */
function followupsView(rep) {
  const L = rep.clients, n = L.length;
  const done = L.filter(contacted), good = L.filter(c => GOOD.includes(fu(c).outcome));
  const cnt = ch => L.filter(c => fu(c)[ch]).length;
  const pr = c => (c.status === 'back') * 1e6 - (c.auto * 1e4) - (c.streak * 1e3) - (c.days ?? 999);
  const lists = {
    todo: L.filter(c => !contacted(c)).sort((a, b) => pr(a) - pr(b)),
    wait: L.filter(c => contacted(c) && !GOOD.includes(fu(c).outcome)),
    good,
  };
  const tabs = [['todo', 'To contact'], ['wait', 'Contacted, waiting'], ['good', 'Replied or booked']];
  const list = lists[S.fuTab] || lists.todo;
  return hero(rep, `<em>${done.length}</em> of ${n} contacted`, `Mark each client as SMS sent, email sent or called. Use the copy buttons to paste a personalised message straight into Mindbody.`) +
  `<div class="lift grid g4">
    <div class="card kpi dark">${ring(pct(done.length, n))}<div class="lbl">Contacted</div><div class="v">${done.length}<small>of ${n}</small></div><div class="d">${pct(done.length, n)}% of this week's list</div></div>
    <div class="card kpi"><div class="lbl">SMS sent</div><div class="v">${cnt('sms')}</div><div class="d">${cnt('call')} called</div></div>
    <div class="card kpi"><div class="lbl">Email sent</div><div class="v">${cnt('email')}</div><div class="d">Follow-up emails this week</div></div>
    <div class="card kpi"><div class="lbl">Replied or booked</div><div class="v">${good.length}</div><div class="d">${L.filter(c => fu(c).outcome === 'Booked back in').length} booked back in</div></div>
  </div>
  <div class="card mt">
    <div class="toolbar"><div class="seg">${tabs.map(([k, l]) => `<button class="${k === S.fuTab ? 'on' : ''}" onclick="S.fuTab='${k}';render()">${l} <b>${lists[k].length}</b></button>`).join('')}</div>
      <div style="flex:1"></div><a class="btn sm" href="#/templates">Edit templates</a></div>
    <div class="fu-list">${list.map(c => fuRow(c)).join('') || `<div class="muted" style="padding:30px;text-align:center">${S.fuTab === 'todo' ? 'Everyone on the list has been contacted. 🎉' : 'Nobody here yet.'}</div>`}</div>
  </div>`;
}
function fuRow(c) {
  const t = tplsFor(c, 'sms')[0], te = tplsFor(c, 'email')[0], f = fu(c);
  return `<div class="fu-row" onclick="openClient('${esc(c.key)}')">
    <div class="nm">${esc(c.name)}<small>${esc(c.groups.join(', ') || '—')} · ${esc(c.options[0] || '')}</small></div>
    <div>${statusPill(c)} ${repeatTag(c)}</div>
    <div class="small">${c.phone ? esc(c.phone) : '<span class="muted">No phone</span>'}<br><span class="muted trunc" style="display:inline-block;max-width:200px">${esc(c.email || 'No email')}</span></div>
    <div class="chs" onclick="event.stopPropagation()">${chChips(c, true)}${f.outcome ? `<span class="chip">${esc(f.outcome)}</span>` : ''}</div>
    <div class="row2" onclick="event.stopPropagation()">
      ${t && c.phone ? `<button class="btn sm" data-tip="Copy “${esc(t.name)}” for ${esc(c.name)} and mark SMS sent" onclick="copyMsg(fill(tplsFor(findClient('${esc(c.key)}'),'sms')[0].body,findClient('${esc(c.key)}')),'${esc(c.key)}','sms')">${ICON.copy} SMS</button>` : ''}
      ${te && c.email ? `<button class="btn sm" data-tip="Open the “${esc(te.name)}” email for ${esc(c.name)}" onclick="S.tplCh='email';openClient('${esc(c.key)}')">${ICON.mail} Email</button>` : ''}
    </div>
  </div>`;
}

/* ---------- Templates page ---------- */
function templatesView(rep) {
  const st = tplStore(), sample = rep && rep.clients.find(c => c.status === 'away') || rep && rep.clients[0];
  return (rep ? hero(rep, 'Message templates', 'Write each message once. The words in {curly brackets} are filled in from each client’s details in the Excel when you open them.') : '<div style="height:24px"></div>') +
  `<div class="${rep ? 'lift ' : ''}grid g-side">
    <div class="card"><div class="card-h"><h3>Your templates</h3><span class="row2"><button class="btn sm" onclick="addTpl('sms')">+ SMS</button><button class="btn sm" onclick="addTpl('email')">+ Email</button></span></div>
      ${st.list.map((t, i) => `<div class="tpl">
        <div class="row2"><span class="chip">${t.ch === 'sms' ? 'SMS' : 'Email'}</span>
          <input class="input" style="flex:1" value="${esc(t.name)}" oninput="editTpl(${i},'name',this.value)" aria-label="Template name">
          <select class="select" onchange="editTpl(${i},'for',this.value,true)" aria-label="Use for">${Object.entries(FOR).map(([k, l]) => `<option value="${k}" ${k === t.for ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>
          <button class="btn sm ghost" onclick="delTpl(${i})">Delete</button></div>
        ${t.ch === 'email' ? `<input class="input mt" style="width:100%" value="${esc(t.subject || '')}" placeholder="Subject" oninput="editTpl(${i},'subject',this.value)">` : ''}
        <textarea class="note mt msg" rows="${t.ch === 'email' ? 9 : 4}" oninput="editTpl(${i},'body',this.value)">${esc(t.body)}</textarea>
        ${sample ? `<div class="preview"><span class="lbl">Preview for ${esc(sample.name)}</span><div id="pv${i}">${esc(fill(t.body, sample))}</div></div>` : ''}
      </div>`).join('')}
      <div class="row2 mt"><button class="btn sm ghost" onclick="resetTpl()">Reset to the starter templates</button></div>
    </div>
    <div>
      <div class="card"><h3>Signed by</h3><p class="small muted">Used for {sender}.</p><input class="input" style="width:100%" value="${esc(st.sender || '')}" oninput="const s=tplStore();s.sender=this.value;saveTplStore(s)"></div>
      <div class="card mt"><h3>Fill-in words</h3><p class="small muted">Type these into a template. They are replaced with each client’s details from the Excel.</p>
        <div class="ph">${PH.map(([k, l, f]) => `<div><code>{${k}}</code><span>${esc(l)}${sample ? `<br><b>${esc(f(sample)) || '<i class="muted">blank</i>'}</b>` : ''}</span></div>`).join('')}</div></div>
    </div>
  </div>`;
}
let tplT;
function editTpl(i, key, v, now) {
  const st = tplStore(); st.list[i][key] = v; saveTplStore(st);
  const rep = current(), sample = rep && (rep.clients.find(c => c.status === 'away') || rep.clients[0]);
  if (key === 'body' && sample) { const el = document.getElementById('pv' + i); if (el) el.textContent = fill(v, sample); }
  if (now) { clearTimeout(tplT); tplT = setTimeout(() => toast('Template saved'), 200); }
}
function addTpl(ch) {
  const st = tplStore();
  st.list.unshift({ id: ch + '-' + Date.now().toString(36), ch, for: 'any', name: 'New ' + (ch === 'sms' ? 'SMS' : 'email'), subject: ch === 'email' ? 'Hi {first}' : undefined, body: ch === 'sms' ? "Hi {first}, it's {sender} from Kilmore Wellness Centre. " : 'Hi {first},\n\n\n\n{sender}\nKilmore Wellness Centre' });
  saveTplStore(st); render();
}
function delTpl(i) { const st = tplStore(); if (!confirm('Delete the template “' + st.list[i].name + '”?')) return; st.list.splice(i, 1); saveTplStore(st); render(); }
function resetTpl() { if (!confirm('Replace all templates with the starter set? Your edits will be lost.')) return; const st = tplStore(); st.list = JSON.parse(JSON.stringify(DEFAULT_TPL)); saveTplStore(st); render(); }
