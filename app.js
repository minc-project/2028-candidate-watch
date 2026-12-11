// 2028 POTUS Candidate Watch — reads data/site.json and data/days/<date>.json.
// Every value from the data is set with textContent; links only if they start with http(s).
(() => {
  'use strict';
  const S = { party: 'all', view: 'cand', day: '', who: '', q: '', market: 'dem', vidAll: false, site: null, dayData: {} };
  const KINDS = ['Endorsement', 'Campaign move', 'Poll', 'Policy', 'Scrutiny', 'Appearance', 'Other'];
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null && text !== '') e.textContent = String(text); return e; };
  const safe = (u) => (typeof u === 'string' && /^https?:\/\//i.test(u) && !/mail\.google\.com/i.test(u)) ? u : null;
  const link = (text, href, cls) => { const u = safe(href); const a = el(u ? 'a' : 'span', cls || 'src', text || 'source'); if (u) { a.href = u; a.target = '_blank'; a.rel = 'noopener'; } return a; };
  const chip = (party, text) => el('span', 'chip' + (party === 'D' || party === 'R' ? ' ' + party : ''), text);
  const ok = (p) => S.party === 'all' || !p || p === S.party || p === 'Both';
  const d0 = (s) => new Date(String(s) + 'T00:00:00Z');
  const fmt = (s, o) => { const d = d0(s); return isNaN(d) ? String(s || '') : d.toLocaleDateString('en-US', Object.assign({ timeZone: 'UTC' }, o)); };
  const day = (s) => fmt(s, { month: 'short', day: 'numeric' });
  const empty = (box, text, tag) => box.appendChild(el(tag || 'p', 'empty', text));
  const surname = (n) => String(n || '').replace(/,? (Jr\.|Sr\.|II|III)$/, '').split(' ').pop().toLowerCase();
  const who = (r) => (!r.candidate || r.candidate === 'Field') ? ['', 'Whole field'] : [r.party, r.candidate];
  const today = () => (S.site && S.site.asOf) || new Date().toISOString().slice(0, 10);

  function pressed(sel, attr, val) { document.querySelectorAll(sel).forEach((b) => b.setAttribute('aria-pressed', String(b.getAttribute(attr) === val))); }

  // ---------- the race (highlights) ----------
  async function loadDay(d) {
    if (!S.dayData[d]) {
      try { const r = await fetch('data/days/' + d + '.json', { cache: 'no-cache' }); S.dayData[d] = r.ok ? await r.json() : { highlights: [], coverage: [] }; }
      catch (e) { S.dayData[d] = { highlights: [], coverage: [] }; }
    }
    return S.dayData[d];
  }
  function storyItem(r, showWho, showKind) {
    const li = el('li'); const det = el('details'); const sum = el('summary');
    if (showKind) sum.appendChild(el('span', 'tag', r.kind || 'Other'));
    if (showWho) { const [p, n] = who(r); sum.appendChild(chip(p, n)); }
    sum.appendChild(el('span', 'ht', r.headline || String(r.text || '').split(/\s+/).slice(0, 12).join(' ') + '…'));
    det.appendChild(sum);
    const body = el('div', 'det');
    if (r.text) body.appendChild(el('p', null, r.text));
    body.appendChild(link(r.source, r.url));
    det.appendChild(body); li.appendChild(det); return li;
  }
  async function drawRace() {
    const box = $('stories'); const cov = $('coverage');
    const d = S.day || (S.site.days[0] && S.site.days[0].date);
    $('day-label').textContent = d ? fmt(d, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) : '';
    if (!d) { box.replaceChildren(); empty(box, 'No stories yet.'); cov.replaceChildren(); return; }
    const data = await loadDay(d);
    const rows = data.highlights.filter((r) => ok(r.party));
    box.replaceChildren();
    if (!rows.length) empty(box, 'No stories for this day' + (S.party === 'all' ? '.' : ' in this party.'));
    const byKind = S.view === 'kind'; const groups = new Map();
    rows.forEach((r) => { const k = byKind ? (KINDS.includes(r.kind) ? r.kind : 'Other') : who(r)[1]; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); });
    let keys = [...groups.keys()];
    if (byKind) keys.sort((a, b) => KINDS.indexOf(a) - KINDS.indexOf(b));
    else keys = keys.filter((k) => k !== 'Whole field').sort((a, b) => surname(a).localeCompare(surname(b)) || a.localeCompare(b)).concat(groups.has('Whole field') ? ['Whole field'] : []);
    keys.forEach((k) => {
      const list = groups.get(k); const g = el('div', 'grp'); const h = el('div', 'gh');
      h.appendChild(byKind ? el('span', 'tag', k) : chip(k === 'Whole field' ? '' : list[0].party, k));
      h.appendChild(el('span', 'cnt', list.length + (list.length === 1 ? ' story' : ' stories')));
      g.appendChild(h); const ul = el('ul', 'items');
      list.forEach((r) => ul.appendChild(storyItem(r, byKind, !byKind)));
      g.appendChild(ul); box.appendChild(g);
    });
    cov.replaceChildren();
    const c = data.coverage.filter((r) => ok(r.party));
    if (!c.length) empty(cov, 'No coverage items for this day.', 'li');
    c.forEach((r) => {
      const li = el('li'); const top = el('div', 'row');
      top.appendChild(chip(...who(r))); if (r.type) top.appendChild(el('span', 'tag', r.type));
      li.appendChild(top); li.appendChild(el('p', null, r.summary)); li.appendChild(link(r.outlet, r.url)); cov.appendChild(li);
    });
  }

  // ---------- schedule ----------
  function event(r, upcoming) {
    const li = el('li'); const top = el('div', 'row');
    top.appendChild(chip(...who(r))); if (r.status) top.appendChild(el('span', 'st st-' + String(r.status).replace(/[^A-Za-z]/g, ''), r.status));
    li.appendChild(top); li.appendChild(el('p', null, r.event));
    const when = [upcoming ? (r.dateLabel || day(r.date)) : '', r.time, r.location].filter(Boolean).join(' · ');
    if (when) li.appendChild(el('div', 'when', when));
    li.appendChild(link(r.source, r.url)); return li;
  }
  function drawSchedule() {
    const t = today(); const a = $('sched-today'); const b = $('sched-next'); a.replaceChildren(); b.replaceChildren();
    const s = S.site.schedule.filter((r) => ok(r.party));
    const now = s.filter((r) => r.date === t).sort((x, y) => String(x.sortTime || '').localeCompare(String(y.sortTime || '')));
    const next = s.filter((r) => r.date !== t && String(r.endDate || r.date) >= t).sort((x, y) => String(x.date).localeCompare(String(y.date)));
    if (!now.length) empty(a, 'No public events found for today.', 'li'); now.forEach((r) => a.appendChild(event(r, false)));
    if (!next.length) empty(b, 'Nothing scheduled yet.', 'li'); next.forEach((r) => b.appendChild(event(r, true)));
  }

  // ---------- video ----------
  function drawClips() {
    const sel = $('who'); const ul = $('clips');
    const clips = S.site.clips.filter((c) => ok(c.party));
    const names = [...new Set(clips.map((c) => c.candidate).filter(Boolean))].sort((x, y) => surname(x).localeCompare(surname(y)));
    sel.replaceChildren(new Option('Everyone', ''), ...names.map((n) => new Option(n + ' (' + clips.filter((c) => c.candidate === n).length + ')', n)));
    if (!names.includes(S.who)) S.who = ''; sel.value = S.who;
    const rows = clips.filter((c) => !S.who || c.candidate === S.who).sort((x, y) => String(y.date).localeCompare(String(x.date)));
    ul.replaceChildren();
    if (!rows.length) { empty(ul, 'No videos yet.', 'li'); }
    (S.vidAll ? rows : rows.slice(0, 6)).forEach((v) => {
      const li = el('li', 'vcard'); const top = el('div', 'row');
      top.appendChild(el('span', 'tag', v.platform || 'Video')); if (v.kind) top.appendChild(el('span', 'tag', v.kind));
      top.appendChild(el('span', 'src', day(v.date) + (v.duration ? ' · ' + v.duration : '')));
      li.appendChild(top); li.appendChild(el('p', null, v.title));
      const w = el('div', 'row'); w.appendChild(chip(...who(v))); if (v.outlet) w.appendChild(el('span', 'src', v.outlet)); li.appendChild(w);
      li.appendChild(link('▶ Watch', v.url, 'go')); ul.appendChild(li);
    });
    const old = ul.parentNode.querySelector('.more'); if (old) old.remove();
    if (rows.length > 6) { const b = el('button', 'more', S.vidAll ? 'Show fewer' : 'Show all ' + rows.length + ' videos'); b.type = 'button'; b.onclick = () => { S.vidAll = !S.vidAll; drawClips(); }; ul.after(b); }
  }

  // ---------- polls ----------
  const DEM = [['Harris', 'Harris'], ['Newsom', 'Newsom'], ['Buttigieg', 'Buttigieg'], ['Ossoff', 'Ossoff'], ['OcasioCortez', 'Ocasio-Cortez'], ['Shapiro', 'Shapiro'], ['Kelly', 'Kelly']];
  const GOP = [['Vance', 'Vance'], ['Rubio', 'Rubio'], ['TrumpJr', 'Trump Jr.'], ['DeSantis', 'DeSantis'], ['RFKJr', 'RFK Jr.'], ['Cruz', 'Cruz'], ['Haley', 'Haley']];
  function average(polls, cands) {
    polls = polls.filter((p) => p.question !== 'general');
    const ends = polls.map((p) => p.endDate).filter(Boolean).sort(); if (!ends.length) return [];
    const cut = new Date(d0(ends[ends.length - 1]).getTime() - 30 * 864e5).toISOString().slice(0, 10);
    const recent = polls.filter((p) => p.endDate >= cut);
    return cands.map(([k, label]) => { const v = recent.map((p) => p[k]).filter((x) => typeof x === 'number'); return { label, avg: v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length * 10) / 10 : null, n: v.length }; })
      .filter((r) => r.avg !== null).sort((a, b) => b.avg - a.avg);
  }
  function bars(box, rows) {
    box.replaceChildren(); if (!rows.length) { empty(box, 'No checked primary polls in the last 30 days yet.'); return; }
    const max = Math.max(10, ...rows.map((r) => r.avg)); const wrap = el('div', 'bars');
    rows.forEach((r) => { const b = el('div', 'b'); b.appendChild(el('span', null, r.label)); const t = el('span', 't'); const f = el('span'); f.style.width = (r.avg / max * 100) + '%'; t.appendChild(f); b.appendChild(t); const v = el('span', 'v', r.avg + '%'); v.appendChild(el('small', null, 'n=' + r.n)); b.appendChild(v); wrap.appendChild(b); });
    box.appendChild(wrap);
  }
  function table(title, polls, cands) {
    const div = el('div'); div.appendChild(el('h3', null, title)); const sc = el('div', 'scroll'); const t = el('table');
    const hr = el('tr'); ['Pollster', 'Dates', 'Who was asked', 'Sample', ...cands.map((c) => c[1])].forEach((h) => hr.appendChild(el('th', null, h)));
    const th = el('thead'); th.appendChild(hr); t.appendChild(th); const tb = el('tbody');
    polls.slice().sort((a, b) => String(b.endDate).localeCompare(String(a.endDate))).forEach((p) => {
      const tr = el('tr'); const c1 = el('td'); c1.appendChild(link(p.pollster, p.url, 'x')); tr.appendChild(c1);
      [p.dates, p.asked, p.sample].forEach((x) => tr.appendChild(el('td', null, x)));
      cands.forEach(([k]) => tr.appendChild(el('td', 'n', typeof p[k] === 'number' ? p[k] + '%' : '—')));
      tb.appendChild(tr);
    });
    if (!polls.length) { const tr = el('tr'); const td = el('td', null, 'No checked polls yet.'); td.colSpan = cands.length + 4; tr.appendChild(td); tb.appendChild(tr); }
    t.appendChild(tb); sc.appendChild(t); div.appendChild(sc); return div;
  }
  function drawPolls() {
    const site = S.site;
    document.querySelectorAll('.pD').forEach((e) => { e.hidden = S.party === 'R'; });
    document.querySelectorAll('.pR').forEach((e) => { e.hidden = S.party === 'D'; });
    bars($('avg-D'), average(site.polls_dem, DEM)); bars($('avg-R'), average(site.polls_gop, GOP));
    const pt = $('poll-tables'); pt.replaceChildren();
    if (S.party !== 'R') pt.appendChild(table('Democratic primary polls', site.polls_dem, DEM));
    if (S.party !== 'D') pt.appendChild(table('Republican primary polls', site.polls_gop, GOP));
    pt.appendChild(el('p', 'note', '— means the pollster did not test that candidate. RV registered voters, LV likely voters, A adults.'));
    const mu = $('matchups'); mu.replaceChildren(); const groups = new Map();
    site.polls_general.filter((p) => p.dem && p.rep).forEach((p) => { const k = p.rep + ' vs ' + p.dem; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(p); });
    const pairs = [...groups.values()].map((g) => g.sort((a, b) => String(b.endDate).localeCompare(String(a.endDate)))).sort((a, b) => String(b[0].endDate).localeCompare(String(a[0].endDate)));
    if (!pairs.length) empty(mu, 'No checked head-to-head polls yet.', 'li');
    const mg = (m) => m === 0 ? 'Tied' : (m > 0 ? 'D+' : 'R+') + Math.abs(Math.round(m * 10) / 10);
    pairs.forEach((g) => {
      const p = g[0]; const li = el('li'); const top = el('div', 'mu-top');
      top.appendChild(el('span', null, p.dem + ' ' + p.demPct + '%')); top.appendChild(el('span', null, mg(p.demPct - p.repPct))); top.appendChild(el('span', null, p.rep + ' ' + p.repPct + '%'));
      const bar = el('div', 'mu-bar'); const a = el('span'); a.style.width = p.demPct + '%'; a.style.background = 'var(--d)'; const gap = el('span'); gap.style.flex = '1'; const b = el('span'); b.style.width = p.repPct + '%'; b.style.background = 'var(--r)';
      bar.append(a, gap, b); bar.setAttribute('role', 'img'); bar.setAttribute('aria-label', p.dem + ' ' + p.demPct + '%, ' + p.rep + ' ' + p.repPct + '%');
      const meta = el('div', 'mu-meta'); meta.appendChild(link([p.pollster, p.dates, p.sample].filter(Boolean).join(' · '), p.url));
      const cut = new Date(d0(p.endDate).getTime() - 90 * 864e5).toISOString().slice(0, 10); const rec = g.filter((x) => String(x.endDate) >= cut);
      if (rec.length > 1) meta.appendChild(el('span', null, rec.length + '-poll avg ' + mg(rec.reduce((s, x) => s + x.demPct - x.repPct, 0) / rec.length)));
      li.append(top, bar, meta); mu.appendChild(li);
    });
  }

  // ---------- prediction markets ----------
  function drawOdds() {
    const box = $('odds'); box.replaceChildren();
    const docs = S.site.odds.filter((o) => String(o.id).startsWith(S.market + '-'));
    if (!docs.length) { empty(box, 'Market prices will appear after the next update.'); return; }
    const grid = el('div', 'odds');
    docs.sort((a, b) => String(a.exchange).localeCompare(String(b.exchange))).forEach((o) => {
      const col = el('div'); col.appendChild(el('h3', null, o.exchange || o.id));
      let rows = Array.isArray(o.rows) ? o.rows : []; rows = rows.filter((r) => ok(r.party) && r.pct >= 2).sort((a, b) => b.pct - a.pct);
      const ul = el('ul', 'list'); if (!rows.length) empty(ul, 'No one at 2% or more.', 'li');
      rows.forEach((r) => { const li = el('li', 'row'); li.style.justifyContent = 'space-between'; const n = el('span'); n.appendChild(chip(r.party, r.name)); li.appendChild(n); li.appendChild(el('span', null, r.pct + '%')); ul.appendChild(li); });
      col.appendChild(ul); const m = el('p', 'note'); m.appendChild(link('As of ' + (o.asOf ? new Date(o.asOf).toLocaleString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' ET' : 'unknown'), o.url)); col.appendChild(m);
      grid.appendChild(col);
    });
    box.appendChild(grid);
  }

  // ---------- candidates ----------
  function drawRoster() {
    const box = $('people'); box.replaceChildren(); const q = S.q;
    [['D', 'Democrats'], ['R', 'Republicans']].forEach(([p, label]) => {
      if (!ok(p)) return;
      const people = S.site.roster.filter((x) => x.party === p && (!q || [x.name, x.role, x.note, x.status].join(' ').toLowerCase().includes(q)))
        .sort((a, b) => ((a.status === 'Out of the race') - (b.status === 'Out of the race')) || ((a.rank || 99) - (b.rank || 99)) || surname(a.name).localeCompare(surname(b.name)));
      const col = el('div', 'col' + p); const nOut = people.filter((x) => x.status === 'Out of the race').length;
      col.appendChild(el('h3', null, label + ' · ' + (people.length - nOut) + (nOut ? ' in the race, ' + nOut + ' out' : '')));
      const ul = el('ul', 'people'); let hdr = false;
      if (!people.length) empty(ul, 'No matches.', 'li');
      people.forEach((x) => {
        const out = x.status === 'Out of the race';
        if (out && !hdr) { hdr = true; ul.appendChild(el('li', 'outhdr', 'Out of the race')); }
        const li = el('li', out ? 'out' : null); const top = el('div', 'row');
        top.appendChild(el('span', 'nm', x.name)); top.appendChild(el('span', 's s-' + String(x.status || '').replace(/[^A-Za-z]/g, ''), x.status));
        li.appendChild(top); li.appendChild(el('div', 'role', x.role));
        if (out && (x.outStatement || x.outDate)) { const oq = el('div', 'outq'); oq.appendChild(el('b', null, 'Left the race' + (x.outDate ? ' ' + fmt(x.outDate, { month: 'short', day: 'numeric', year: 'numeric' }) : '') + ': ')); oq.appendChild(document.createTextNode((x.outStatement || '') + ' ')); if (x.outUrl) oq.appendChild(link(x.outSource || 'source', x.outUrl)); li.appendChild(oq); }
        const pp = el('p', null, x.note ? x.note + ' ' : ''); if (x.url) pp.appendChild(link(x.source, x.url)); li.appendChild(pp);
        ul.appendChild(li);
      });
      col.appendChild(ul); box.appendChild(col);
    });
  }

  // ---------- calendar ----------
  function drawCalendar() {
    const box = $('cal'); const shared = $('cal-shared'); box.replaceChildren(); shared.replaceChildren(); const cal = S.site.calendar;
    [['D', 'Democratic calendar (DNC)'], ['R', 'Republican calendar (RNC)']].forEach(([p, label]) => {
      if (!ok(p)) return;
      const rows = cal.filter((r) => r.party === p && (r.order || 0) < 10).sort((a, b) => (a.order || 0) - (b.order || 0));
      const col = el('div', 'col' + p); col.appendChild(el('h3', null, label)); const ol = el('ol', 'steps');
      rows.forEach((r) => { const li = el('li'); li.appendChild(el('span', 'num', r.order)); const b = el('div'); const t = el('div', 'row'); t.appendChild(el('b', null, r.state + (r.contest ? ' ' + String(r.contest).toLowerCase() : ''))); if (r.status) t.appendChild(el('span', 'tag', r.status)); b.appendChild(t); b.appendChild(el('div', 'when', r.dateLabel)); if (r.note) b.appendChild(el('p', null, r.note)); if (r.url) b.appendChild(link(r.source, r.url)); li.appendChild(b); ol.appendChild(li); });
      col.appendChild(ol); box.appendChild(col);
    });
    cal.filter((r) => (r.order || 0) >= 10 && (r.party === 'Both' || ok(r.party))).sort((a, b) => String(a.date).localeCompare(String(b.date))).forEach((r) => {
      const m = el('div', 'mile'); m.appendChild(el('b', null, r.state)); m.appendChild(el('div', 'when', r.dateLabel)); if (r.note) m.appendChild(el('p', null, r.note)); if (r.url) m.appendChild(link(r.source, r.url)); shared.appendChild(m);
    });
  }

  function drawAll() { drawRace(); drawSchedule(); drawClips(); drawPolls(); drawOdds(); drawRoster(); drawCalendar(); }

  function wire() {
    document.querySelectorAll('[data-party]').forEach((b) => b.addEventListener('click', () => { S.party = b.dataset.party; pressed('[data-party]', 'data-party', S.party); drawAll(); }));
    document.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => { S.view = b.dataset.view; pressed('[data-view]', 'data-view', S.view); drawRace(); }));
    document.querySelectorAll('[data-market]').forEach((b) => b.addEventListener('click', () => { S.market = b.dataset.market; pressed('[data-market]', 'data-market', S.market); drawOdds(); }));
    $('day').addEventListener('change', (e) => { S.day = e.target.value; drawRace(); });
    $('who').addEventListener('change', (e) => { S.who = e.target.value; S.vidAll = false; drawClips(); });
    $('q').addEventListener('input', (e) => { S.q = e.target.value.trim().toLowerCase(); drawRoster(); });
  }

  async function start() {
    wire();
    try {
      const r = await fetch('data/site.json', { cache: 'no-cache' });
      if (!r.ok) throw new Error(r.status);
      S.site = await r.json();
    } catch (e) {
      $('edition').textContent = 'data unavailable'; empty($('stories'), 'The data could not be loaded. Please try again in a few minutes.'); return;
    }
    const s = S.site;
    $('edition').textContent = s.edition || (s.asOf ? 'As of ' + day(s.asOf) : '');
    $('preview-note').hidden = !s.preview;
    $('built').textContent = 'Site last rebuilt ' + new Date(s.built).toLocaleString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' ET.' + (s.nextUpdate ? ' Next update: ' + s.nextUpdate + '.' : '');
    const sel = $('day');
    sel.replaceChildren(...s.days.map((d, i) => new Option((i === 0 ? 'Latest, ' : '') + fmt(d.date, { weekday: 'short', month: 'short', day: 'numeric' }) + ' (' + d.highlights + ')', d.date)));
    drawAll();
  }
  start();
})();
