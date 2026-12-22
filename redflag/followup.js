/* =====================================================
   Follow-ups and message templates for the red flag report.
   • Per client, per week: SMS sent / Email sent / Called (each dated),
     an outcome and a note. Saved in this browser only.
   • SMS and email templates, filled in from each client's details in the
     imported Excel, ready to copy into Mindbody messenger.
   Loaded before redflag.js; uses its helpers at run time.
   ===================================================== */
'use strict';

const SENDER = 'Renzel';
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
    "Hi {first}! It's {sender} from Kilmore Wellness Centre 😊 We noticed your last visit was {lastvisit} ({class}), so it's been {timeaway} since we've seen you. Your {pricing} is still active, so is everything okay? Would you like me to book your next class? Just reply here." },
  { id: 'sms-repeat', ch: 'sms', for: 'repeat', name: 'Second check-in', body:
    "Hi {first}, {sender} from Kilmore Wellness Centre again 👋 Your last visit was {lastvisit} ({class}), so it's been {timeaway}. Your {pricing} is still active. Is there anything that would make it easier to get to class, like a different time or class type? Reply here and I'll help you book in." },
  { id: 'sms-none', ch: 'sms', for: 'none', name: "We'd love to see you back", body:
    "Hi {first}, it's {sender} from Kilmore Wellness Centre. We haven't seen you in the studio in the last 12 months, but your {pricing} is still active and we'd love to have you back! Reply here and I'll help you find a class time that suits your week." },
  { id: 'sms-back', ch: 'sms', for: 'back', name: 'Welcome back', body:
    "Hi {first}, it was so lovely to see you back at KWC on {lastvisit}! 🙌 Let me know if you'd like a hand booking your next {class} class. {sender}" },
  { id: 'email-away', ch: 'email', for: 'away', name: 'Checking in', subject: "We've missed you at KWC, {first}", body:
    "Hi {first},\n\nI hope you're well! I noticed your last visit was {lastvisit} ({class}), so it's been {timeaway} since we've seen you in the studio.\n\nYour {pricing} is still active and we'd love to see you back. If your routine has changed, just reply and let me know what times suit you and I'll help you book in.\n\nIf anything is getting in the way, like an injury, a busy patch or a change in plans, let us know. We're always happy to help.\n\nSee you soon,\n{sender}\nKilmore Wellness Centre" },
  { id: 'email-none', ch: 'email', for: 'none', name: "We'd love to have you back", subject: '{first}, your KWC membership is waiting for you', body:
    "Hi {first},\n\nIt's {sender} from Kilmore Wellness Centre. We haven't seen you in the studio in the last 12 months, but your {pricing} is still active and we'd love to welcome you back.\n\nIf you're not sure where to start, reply to this email and I'll help you pick a class and time that fit your week.\n\nWarm regards,\n{sender}\nKilmore Wellness Centre" },
];
const tplStore = () => ({ sender: SENDER, list: DEFAULT_TPL });
const situation = c => c.status === 'back' ? 'back' : c.status === 'none' ? 'none' : c.streak > 1 ? 'repeat' : 'away';
function tplsFor(c, ch) {
  const sit = situation(c), rank = t => t.for === sit ? 0 : (t.for === 'away' && sit === 'repeat') || (t.for === 'repeat' && sit === 'away') ? 1 : t.for === 'any' ? 2 : 3;
  return tplStore().list.filter(t => t.ch === ch).sort((a, b) => rank(a) - rank(b));
}

/* ---------- placeholders, filled from the client's row in the Excel ---------- */
const PH = [
  ['first', 'First name', c => { const f = (dn(c).split(/\s+/)[0] || ''); return f.charAt(0).toUpperCase() + f.slice(1).toLowerCase(); }],
  ['name', 'Full name', c => dn(c)],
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
    .replace(/\s*\(\s*\)/g, '').replace(/[ \t]{2,}/g, ' ').replace(/ ([,.!?])/g, '$1');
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
  toast(on ? CH[ch].label + ' for ' + dn(c) : CH[ch].label + ' cleared');
  rerender(k);
}
function setOutcome(k, v) { const c = findClient(k); if (c) { setFu(c, { outcome: v }); rerender(k); } }
const shortDate = iso => { const d = new Date(iso); return d.getDate() + ' ' + MON[d.getMonth()]; };
function chChips(c, small) {
  const f = fu(c);
  return Object.entries(CH).map(([ch, d]) => `<button class="ch ${f[ch] ? 'on' : ''} ${small ? 'sm' : ''}" onclick="event.stopPropagation();toggleCh('${esc(c.key)}','${ch}')" data-tip="${f[ch] ? esc(d.label + ' ' + shortDate(f[ch])) + '. Click to clear.' : 'Mark ' + d.label.toLowerCase()}">${ICON[d.icon]}${small ? '' : `<span>${f[ch] ? esc(d.label) + ' · ' + shortDate(f[ch]) : esc(d.verb)}</span>`}</button>`).join('');
}

/* ---------- copying ---------- */
/* copy that works everywhere: the old copy command first (fine inside a click, even where the
   clipboard API is blocked), then the clipboard API, and if both fail a box to copy by hand */
function copyToClipboard(text) {
  try {
    const ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0';
    document.body.appendChild(ta);
    ta.focus(); ta.select(); ta.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    ta.remove();
    if (ok) return Promise.resolve();
  } catch (e) { }
  if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
  return Promise.reject(new Error('no clipboard'));
}
function markCopied(k, ch) {
  const c = k && findClient(k);
  if (c && ch && !fu(c)[ch]) { setFu(c, { [ch]: new Date().toISOString() }); toast('Copied and marked as ' + CH[ch].label + ' for ' + dn(c)); rerender(k); }
  else toast('Copied. Paste it into Mindbody.');
}
function copyMsg(text, k, ch) {
  copyToClipboard(text).then(() => markCopied(k, ch), () => showCopyBox(text, k, ch));
}
function showCopyBox(text, k, ch) {
  let box = document.getElementById('copyBox');
  if (!box) { box = document.createElement('div'); box.id = 'copyBox'; document.body.appendChild(box); }
  box.innerHTML = `<div class="cb-in"><h3>Copy this message</h3><p class="small muted">Your browser blocked automatic copying. The text is selected: press <b>Ctrl+C</b> (or <b>Cmd+C</b> on a Mac), or long-press on a phone and choose Copy.</p>
    <textarea class="note msg" id="cbText" rows="7" readonly>${esc(text)}</textarea>
    <div class="row2" style="justify-content:flex-end;margin-top:12px"><button class="btn sm" onclick="closeCopyBox()">Close</button>${k && ch ? `<button class="btn sm navy" onclick="closeCopyBox();markCopied('${esc(k)}','${ch}')">Done, mark as ${CH[ch].label}</button>` : ''}</div></div>`;
  box.classList.add('on'); $('#tip').classList.remove('on');
  const t = document.getElementById('cbText'); t.focus(); t.select();
}
function closeCopyBox() { const b = document.getElementById('copyBox'); if (b) b.classList.remove('on'); }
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
  return `<div class="d-sec"><h4>Message for ${esc(fill('{first}', c))}</h4>
    <div class="row2"><div class="seg">${['sms', 'email'].map(x => `<button class="${x === ch ? 'on' : ''}" onclick="S.tplCh='${x}';rerender('${esc(c.key)}')">${x === 'sms' ? 'SMS' : 'Email'}</button>`).join('')}</div>
      ${list.length ? `<select class="select" style="flex:1" onchange="S.tplPick['${esc(c.key)}${ch}']=this.value;rerender('${esc(c.key)}')">${list.map(x => `<option value="${esc(x.id)}" ${t && x.id === t.id ? 'selected' : ''}>${esc(x.name)} · ${esc(FOR[x.for] || '')}</option>`).join('')}</select>` : ''}</div>
    ${!t ? `<p class="muted small">No message for this client.</p>` : `
      ${missing ? `<div class="warn-box">No ${ch === 'sms' ? 'phone number' : 'email'} for ${esc(dn(c))} in the Excel.</div>` : ''}
      ${ch === 'email' ? `<div class="row2 mt"><input class="input" id="tplSubj" style="flex:1" value="${esc(fill(t.subject, c))}"><button class="btn sm" onclick="copyFromBox('tplSubj')">${ICON.copy} Subject</button></div>` : ''}
      <textarea class="note mt msg" id="tplBody" rows="${ch === 'email' ? 12 : 6}">${esc(body)}</textarea>
      <div class="row2" style="justify-content:space-between;margin-top:8px">
        <span class="small muted">${ch === 'sms' ? `${[...body].length} characters · ${seg} SMS` : 'Filled in from their details. Edit before copying if you like.'}</span>
        <span class="row2"><button class="btn sm" onclick="copyFromBox('tplBody')">${ICON.copy} Copy</button>
        <button class="btn sm navy" onclick="copyFromBox('tplBody','${esc(c.key)}','${ch}')">${ICON.copy} Copy & mark ${ch === 'sms' ? 'SMS' : 'email'} sent</button></span>
      </div>`}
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
</div>
    <div class="fu-list">${list.map(c => fuRow(c)).join('') || `<div class="muted" style="padding:30px;text-align:center">${S.fuTab === 'todo' ? 'Everyone on the list has been contacted. 🎉' : 'Nobody here yet.'}</div>`}</div>
  </div>`;
}
function fuRow(c) {
  const te = tplsFor(c, 'email')[0], f = fu(c);
  return `<div class="fu-row" onclick="openClient('${esc(c.key)}')">
    <div class="name-cell"><div class="nm">${esc(dn(c))}<small>${esc(c.groups.join(', ') || '—')} · ${esc(c.options[0] || '')}</small></div><span class="row2" style="flex-wrap:nowrap">${copySmsBtn(c)}${delBtn(c)}</span></div>
    <div>${statusPill(c)} ${repeatTag(c)}</div>
    <div class="small">${c.phone ? esc(c.phone) : '<span class="muted">No phone</span>'}<br><span class="muted trunc" style="display:inline-block;max-width:200px">${esc(c.email || 'No email')}</span></div>
    <div class="chs" onclick="event.stopPropagation()">${chChips(c, true)}${f.outcome ? `<span class="chip">${esc(f.outcome)}</span>` : ''}</div>
    <div class="row2" onclick="event.stopPropagation()">
      ${te && c.email ? `<button class="btn sm" data-tip="Open the “${esc(te.name)}” email for ${esc(dn(c))}" onclick="S.tplCh='email';openClient('${esc(c.key)}')">${ICON.mail} Email</button>` : ''}
    </div>
  </div>`;
}

/* ---------- one-click copy beside each client's name ---------- */
function smsFor(c) { const t = tplsFor(c, 'sms')[0]; return t ? fill(t.body, c) : ''; }
function copySms(k) { const c = findClient(k); if (c) copyMsg(smsFor(c), k, 'sms'); }
function copySmsBtn(c) {
  const msg = smsFor(c), sent = fu(c).sms;
  if (!msg) return '';
  return `<button class="copy-sms ${sent ? 'sent' : ''}" onclick="event.stopPropagation();copySms('${esc(c.key)}')" data-tip="${esc('<b>' + (sent ? 'SMS sent ' + shortDate(sent) + '. Click to copy again.' : 'Copy this SMS for ' + esc(dn(c))) + '</b><br>' + esc(msg))}">${ICON.copy}<span>${sent ? 'SMS sent' : 'Copy SMS'}</span></button>`;
}

/* ---------- remove a client who is off the list ---------- */
const TRASH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6"/></svg>';
function delBtn(c) { return `<button class="del-btn viewer-hide" onclick="event.stopPropagation();removeClient('${esc(c.key)}')" data-tip="Remove ${esc(dn(c))} from this week's list" aria-label="Remove ${esc(dn(c))}">${TRASH}</button>`; }
function removeClient(k) {
  if (isViewer()) return;
  const c = findClient(k); if (!c) return;
  setFu(c, { removed: new Date().toISOString() });
  closeClient();
  toast(dn(c) + ' moved to Removed');
  render();
}
function restoreClient(k) {
  const c = findClient(k); if (!c) return;
  setFu(c, { removed: null });
  toast(dn(c) + ' is back on the list');
  render();
}
function removedView(rep) {
  if (!rep) return emptyView();
  const w = rep.week.start, gone = rep.clients.filter(c => removedAt(w, c)).sort((a, b) => removedAt(w, b).localeCompare(removedAt(w, a)));
  return hero(live(rep), 'Removed clients', `Clients taken off the ${esc(weekLabel(rep.week))} list. They no longer show in memberships, class types, clients or follow-ups. Restore puts them back.`) +
  `<div class="lift card">${gone.length ? `<div class="fu-list">${gone.map(c => `<div class="fu-row" onclick="openClient('${esc(c.key)}')">
      <div class="nm">${esc(dn(c))}<small>${esc(c.id ? '#' + c.id + ' · ' : '')}${esc(c.groups.join(', ') || '—')} · ${esc(c.options[0] || '')}</small></div>
      <div>${statusPill(c)}</div>
      <div class="small">${esc(c.cat || '—')}<br><span class="muted">${esc(c.phone || '')}</span></div>
      <div class="small muted">Removed ${new Date(removedAt(w, c)).toLocaleString('en-AU', { dateStyle: 'medium', timeStyle: 'short' })}</div>
      <div onclick="event.stopPropagation()">${isViewer() ? '' : `<button class="btn sm navy" onclick="restoreClient('${esc(c.key)}')">↩ Restore</button>`}</div>
    </div>`).join('')}</div>` : '<div class="muted" style="padding:30px;text-align:center">Nobody has been removed from this week’s list.</div>'}</div>`;
}
