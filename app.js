// 2028 POTUS Candidate Watch — reads data/site.json, data/days/<date>.json and data/people/<slug>.json.
// Every value from the data is set with textContent; links only if they start with http(s).
(() => {
  'use strict';
  const S = { day: '', kind: '', who: '', q: '', market: 'dem', vidAll: false, site: null, dayData: {}, people: {}, bySlug: {}, byName: {} };
  const KINDS = ['Endorsement', 'Poll', 'Campaign move', 'Staffing', 'Policy', 'Scrutiny', 'Appearance', 'Other'];
  const SECTIONS = ['today', 'candidates', 'schedule', 'polls', 'markets', 'watch', 'calendar'];
  const POLLKEY = { 'Kamala Harris': 'Harris', 'Gavin Newsom': 'Newsom', 'Pete Buttigieg': 'Buttigieg', 'Jon Ossoff': 'Ossoff', 'Alexandria Ocasio-Cortez': 'OcasioCortez', 'Josh Shapiro': 'Shapiro', 'Mark Kelly': 'Kelly',
    'JD Vance': 'Vance', 'Marco Rubio': 'Rubio', 'Donald Trump Jr.': 'TrumpJr', 'Ron DeSantis': 'DeSantis', 'Robert F. Kennedy Jr.': 'RFKJr', 'Ted Cruz': 'Cruz', 'Nikki Haley': 'Haley' };
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null && text !== '') e.textContent = String(text); return e; };
  const safe = (u) => (typeof u === 'string' && /^https?:\/\//i.test(u) && !/mail\.google\.com/i.test(u)) ? u : null;
  const link = (text, href, cls) => { const u = safe(href); const a = el(u ? 'a' : 'span', cls || 'src', text || 'source'); if (u) { a.href = u; a.target = '_blank'; a.rel = 'noopener'; } return a; };
  const slug = (n) => String(n || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '');
  const names = (s) => String(s || '').split(';').map((x) => x.trim()).filter(Boolean);
  const isField = (r) => !r.candidate || r.candidate === 'Field' || r.party === 'Both' || !r.party;
  const d0 = (s) => new Date(String(s) + 'T00:00:00Z');
  const fmt = (s, o) => { const d = d0(s); return isNaN(d) ? String(s || '') : d.toLocaleDateString('en-US', Object.assign({ timeZone: 'UTC' }, o)); };
  const day = (s) => fmt(s, { month: 'short', day: 'numeric' });
  const longDay = (s) => fmt(s, { weekday: 'long', month: 'long', day: 'numeric' });
  const et = (iso) => new Date(iso).toLocaleString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' ET';
  const empty = (box, text, tag) => box.appendChild(el(tag || 'p', 'empty', text));
  const surname = (n) => String(n || '').replace(/,? (Jr\.|Sr\.|II|III)$/, '').split(' ').pop().toLowerCase();
  const today = () => (S.site && S.site.asOf) || new Date().toISOString().slice(0, 10);
  const kindOf = (r) => KINDS.includes(r.kind) ? r.kind : 'Other';
  const pill = (k) => el('span', 'pill k-' + k.replace(/[^A-Za-z]/g, ''), k);
  const sq = (p) => el('span', 'sq ' + (p === 'D' || p === 'R' ? p : 'F'), p === 'D' || p === 'R' ? p : '·');

  // A name, or "A; B", as links to each person's page (plain text if not on the roster).
  function who(candidate, party, withSq) {
    const span = el('span', 'row');
    if (withSq) span.appendChild(sq(party));
    const list = names(candidate);
    if (!list.length || candidate === 'Field') { span.appendChild(el('span', 'who', 'Whole field')); return span; }
    list.forEach((n, i) => {
      if (i) span.appendChild(document.createTextNode(' · '));
      const p = S.byName[n];
      const a = el(p ? 'a' : 'span', 'who', n); if (p) a.href = '#' + slug(n);
      span.appendChild(a);
    });
    return span;
  }
  function pressed(sel, attr, val) { document.querySelectorAll(sel).forEach((b) => b.setAttribute('aria-pressed', String(b.getAttribute(attr) === val))); }

  // ---------- today ----------
  async function loadDay(d) {
    if (!S.dayData[d]) {
      try { const r = await fetch('data/days/' + d + '.json', { cache: 'no-cache' }); S.dayData[d] = r.ok ? await r.json() : { highlights: [], coverage: [] }; }
      catch (e) { S.dayData[d] = { highlights: [], coverage: [] }; }
    }
    return S.dayData[d];
  }
  function story(r) {
    const li = el('li'); const det = el('details'); const sum = el('summary');
    sum.appendChild(pill(kindOf(r)));
    sum.appendChild(el('span', 'ht', r.headline || String(r.text || '').split(/\s+/).slice(0, 12).join(' ') + '…'));
    det.appendChild(sum); const body = el('div', 'det');
    if (r.text) body.appendChild(el('p', null, r.text));
    body.appendChild(link(r.source, r.url)); det.appendChild(body); li.appendChild(det); return li;
  }
  function legend(rows) {
    const box = $('legend'); box.replaceChildren();
    const all = el('button', 'pill all', 'All stories (' + rows.length + ')'); all.type = 'button'; all.dataset.kind = '';
    box.appendChild(all);
    KINDS.forEach((k) => { const n = rows.filter((r) => kindOf(r) === k).length; const b = pill(k + ' (' + n + ')'); b.className = 'pill k-' + k.replace(/[^A-Za-z]/g, ''); const btn = el('button', b.className, b.textContent); btn.type = 'button'; btn.dataset.kind = k; btn.disabled = !n; box.appendChild(btn); });
    box.querySelectorAll('button').forEach((b) => { b.setAttribute('aria-pressed', String(b.dataset.kind === S.kind)); b.onclick = () => { S.kind = S.kind === b.dataset.kind ? '' : b.dataset.kind; drawToday(); }; });
  }
  async function drawToday() {
    const d = S.day || (S.site.days[0] && S.site.days[0].date);
    $('day-label').textContent = d ? '· ' + longDay(d) : '';
    const data = d ? await loadDay(d) : { highlights: [], coverage: [] };
    legend(data.highlights);
    const rows = data.highlights.filter((r) => !S.kind || kindOf(r) === S.kind);
    ['D', 'R'].forEach((p) => {
      const box = $('col-' + p); box.replaceChildren();
      const mine = rows.filter((r) => !isField(r) && r.party === p);
      $('n-' + p).textContent = mine.length + (mine.length === 1 ? ' story' : ' stories');
      const groups = new Map(); mine.forEach((r) => { if (!groups.has(r.candidate)) groups.set(r.candidate, []); groups.get(r.candidate).push(r); });
      const keys = [...groups.keys()].sort((a, b) => surname(names(a)[0]).localeCompare(surname(names(b)[0])) || a.localeCompare(b));
      if (!keys.length) empty(box, 'No ' + (S.kind ? S.kind.toLowerCase() + ' ' : '') + 'stories for this day.').style.padding = '12px 14px';
      keys.forEach((k) => {
        const g = el('div', 'cand'); const h = el('div', 'row'); h.appendChild(who(k, p, true));
        const n = groups.get(k).length; h.appendChild(el('span', 'cnt', n + (n === 1 ? ' story' : ' stories'))); g.appendChild(h);
        const ul = el('ul', 'items'); groups.get(k).forEach((r) => ul.appendChild(story(r))); g.appendChild(ul); box.appendChild(g);
      });
    });
    const f = $('col-F'); f.replaceChildren(); const field = rows.filter(isField);
    $('n-F').textContent = field.length + (field.length === 1 ? ' story' : ' stories');
    if (!field.length) empty(f, 'No stories about the whole field for this day.', 'li');
    field.forEach((r) => f.appendChild(story(r)));
    const cov = $('coverage'); cov.replaceChildren();
    if (!data.coverage.length) empty(cov, 'No coverage items for this day.', 'li');
    data.coverage.slice().sort((a, b) => surname(names(a.candidate)[0]).localeCompare(surname(names(b.candidate)[0]))).forEach((r) => cov.appendChild(covItem(r, true)));
  }
  function covItem(r, showWho) {
    const li = el('li'); const top = el('div', 'row');
    if (showWho) top.appendChild(who(r.candidate, r.party, true));
    if (r.type) top.appendChild(el('span', 'tag', r.type));
    if (!showWho && r.date) top.appendChild(el('span', 'src', day(r.date)));
    li.appendChild(top); li.appendChild(el('p', null, r.summary)); li.appendChild(link(r.outlet, r.url)); return li;
  }

  // ---------- rail ----------
  function upcoming() {
    const t = today();
    return S.site.schedule.filter((r) => String(r.endDate || r.date) >= t).sort((x, y) => String(x.date).localeCompare(String(y.date)) || String(x.sortTime || '').localeCompare(String(y.sortTime || '')));
  }
  function event(r, showWho) {
    const li = el('li'); const top = el('div', 'row');
    if (showWho) top.appendChild(who(r.candidate, r.party, true));
    if (r.status) top.appendChild(el('span', 'st st-' + String(r.status).replace(/[^A-Za-z]/g, ''), r.status));
    li.appendChild(top); li.appendChild(el('p', null, r.event));
    const when = [r.dateLabel || day(r.date), r.time, r.location].filter(Boolean).join(' · ');
    if (when) li.appendChild(el('div', 'when', when));
    li.appendChild(link(r.source, r.url)); return li;
  }
  function clipItem(v, showWho) {
    const li = el('li'); const top = el('div', 'row');
    top.appendChild(el('span', 'tag', v.platform || 'Video')); top.appendChild(el('span', 'src', day(v.date) + (v.duration ? ' · ' + v.duration : '')));
    li.appendChild(top); li.appendChild(el('p', null, v.title));
    if (showWho) li.appendChild(who(v.candidate, v.party, true));
    li.appendChild(link('▶ Watch' + (v.outlet ? ' · ' + v.outlet : ''), v.url, 'go')); return li;
  }
  const newestClips = () => S.site.clips.slice().sort((x, y) => String(y.date).localeCompare(String(x.date)));
  function drawRail() {
    const s = $('rail-sched'); s.replaceChildren(); const up = upcoming().slice(0, 5);
    if (!up.length) empty(s, 'Nothing scheduled yet.', 'li'); up.forEach((r) => s.appendChild(event(r, true)));
    const o = $('rail-odds'); o.replaceChildren(); let asOf = '';
    [['dem', 'Democratic nominee', 'D'], ['gop', 'Republican nominee', 'R']].forEach(([m, label, p]) => {
      const doc = S.site.odds.find((x) => x.id === m + '-kalshi'); if (!doc) return; asOf = doc.asOf || asOf;
      const box = el('div', 'mbars'); box.appendChild(el('h3', null, label));
      (doc.rows || []).slice().sort((a, b) => b.pct - a.pct).slice(0, 5).forEach((r) => {
        const b = el('div', 'mb'); const n = el('span'); n.appendChild(who(r.name, r.party)); b.appendChild(n);
        const t = el('span', 't'); const f = el('span'); f.style.width = Math.min(100, r.pct) + '%'; f.style.background = p === 'D' ? 'var(--d)' : 'var(--r)'; t.appendChild(f); b.appendChild(t);
        b.appendChild(el('span', 'v', r.pct + '%')); box.appendChild(b);
      });
      o.appendChild(box);
    });
    if (!o.children.length) empty(o, 'Market prices will appear after the next update.');
    $('rail-asof').textContent = asOf ? et(asOf) : '';
    const c = $('rail-clips'); c.replaceChildren(); const cl = newestClips().slice(0, 4);
    if (!cl.length) empty(c, 'No video logged yet.', 'li'); cl.forEach((v) => c.appendChild(clipItem(v, true)));
  }

  // ---------- schedule ----------
  function drawSchedule() {
    const t = today(); const a = $('sched-today'); const b = $('sched-next'); a.replaceChildren(); b.replaceChildren();
    const all = upcoming(); const now = all.filter((r) => r.date === t); const next = all.filter((r) => r.date !== t);
    if (!now.length) empty(a, 'No public events found for today.', 'li'); now.forEach((r) => a.appendChild(event(r, true)));
    if (!next.length) empty(b, 'Nothing scheduled yet.', 'li'); next.forEach((r) => b.appendChild(event(r, true)));
  }

  // ---------- video ----------
  function drawClips() {
    const sel = $('who'); const ul = $('clips'); const clips = newestClips();
    const list = [...new Set(clips.flatMap((c) => names(c.candidate)))].sort((x, y) => surname(x).localeCompare(surname(y)));
    sel.replaceChildren(new Option('Everyone', ''), ...list.map((n) => new Option(n + ' (' + clips.filter((c) => names(c.candidate).includes(n)).length + ')', n)));
    if (!list.includes(S.who)) S.who = ''; sel.value = S.who;
    const rows = clips.filter((c) => !S.who || names(c.candidate).includes(S.who));
    ul.replaceChildren(); if (!rows.length) empty(ul, 'No videos yet.', 'li');
    (S.vidAll ? rows : rows.slice(0, 9)).forEach((v) => { const li = clipItem(v, true); li.className = 'vcard'; ul.appendChild(li); });
    const old = ul.parentNode.querySelector('.more'); if (old) old.remove();
    if (rows.length > 9) { const b = el('button', 'more', S.vidAll ? 'Show fewer' : 'Show all ' + rows.length + ' videos'); b.type = 'button'; b.onclick = () => { S.vidAll = !S.vidAll; drawClips(); }; ul.after(b); }
  }

  // ---------- polls ----------
  const DEM = [['Harris', 'Harris'], ['Newsom', 'Newsom'], ['Buttigieg', 'Buttigieg'], ['Ossoff', 'Ossoff'], ['OcasioCortez', 'Ocasio-Cortez'], ['Shapiro', 'Shapiro'], ['Kelly', 'Kelly']];
  const GOP = [['Vance', 'Vance'], ['Rubio', 'Rubio'], ['TrumpJr', 'Trump Jr.'], ['DeSantis', 'DeSantis'], ['RFKJr', 'RFK Jr.'], ['Cruz', 'Cruz'], ['Haley', 'Haley']];
  const KEYNAME = Object.fromEntries(Object.entries(POLLKEY).map(([n, k]) => [k, n]));
  function average(polls, cands) {
    polls = polls.filter((p) => p.question !== 'general');
    const ends = polls.map((p) => p.endDate).filter(Boolean).sort(); if (!ends.length) return [];
    const cut = new Date(d0(ends[ends.length - 1]).getTime() - 30 * 864e5).toISOString().slice(0, 10);
    const recent = polls.filter((p) => p.endDate >= cut);
    return cands.map(([k, label]) => { const v = recent.map((p) => p[k]).filter((x) => typeof x === 'number'); return { k, label, avg: v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length * 10) / 10 : null, n: v.length }; })
      .filter((r) => r.avg !== null).sort((a, b) => b.avg - a.avg);
  }
  function bars(box, rows, color) {
    box.replaceChildren(); if (!rows.length) { empty(box, 'No checked primary polls in the last 30 days yet.'); return; }
    const max = Math.max(10, ...rows.map((r) => r.avg)); const wrap = el('div', 'bars');
    rows.forEach((r) => {
      const b = el('div', 'b'); const n = el('span'); const nm = KEYNAME[r.k];
      if (nm && S.byName[nm]) { const a = el('a', 'who', r.label); a.href = '#' + slug(nm); n.appendChild(a); } else n.textContent = r.label;
      b.appendChild(n); const t = el('span', 't'); const f = el('span'); f.style.width = (r.avg / max * 100) + '%'; f.style.background = color; t.appendChild(f); b.appendChild(t);
      const v = el('span', 'v', r.avg + '%'); v.appendChild(el('small', null, 'n=' + r.n)); b.appendChild(v); wrap.appendChild(b);
    });
    box.appendChild(wrap);
  }
  function table(title, polls, cands) {
    const div = el('div'); div.appendChild(el('h3', null, title)); const sc = el('div', 'scroll'); const t = el('table');
    const hr = el('tr'); ['Pollster', 'Dates', 'Who was asked', 'Sample', ...cands.map((c) => c[1])].forEach((h) => hr.appendChild(el('th', null, h)));
    const th = el('thead'); th.appendChild(hr); t.appendChild(th); const tb = el('tbody');
    polls.slice().sort((a, b) => String(b.endDate).localeCompare(String(a.endDate))).forEach((p) => {
      const tr = el('tr'); const c1 = el('td'); c1.appendChild(link(p.pollster, p.url, 'x')); tr.appendChild(c1);
      [p.dates, p.asked, p.sample].forEach((x) => tr.appendChild(el('td', null, x)));
      cands.forEach(([k]) => tr.appendChild(el('td', 'n', typeof p[k] === 'number' ? p[k] + '%' : '—'))); tb.appendChild(tr);
    });
    if (!polls.length) { const tr = el('tr'); const td = el('td', null, 'No checked polls yet.'); td.colSpan = cands.length + 4; tr.appendChild(td); tb.appendChild(tr); }
    t.appendChild(tb); sc.appendChild(t); div.appendChild(sc); return div;
  }
  const mg = (m) => m === 0 ? 'Tied' : (m > 0 ? 'D+' : 'R+') + Math.abs(Math.round(m * 10) / 10);
  function matchup(p, g) {
    const li = el('li'); const top = el('div', 'mu-top');
    top.appendChild(el('span', null, p.dem + ' ' + p.demPct + '%')); top.appendChild(el('span', null, mg(p.demPct - p.repPct))); top.appendChild(el('span', null, p.rep + ' ' + p.repPct + '%'));
    const bar = el('div', 'mu-bar'); const a = el('span'); a.style.width = p.demPct + '%'; a.style.background = 'var(--d)'; const gap = el('span'); gap.style.flex = '1'; const b = el('span'); b.style.width = p.repPct + '%'; b.style.background = 'var(--r)';
    bar.append(a, gap, b); bar.setAttribute('role', 'img'); bar.setAttribute('aria-label', p.dem + ' ' + p.demPct + '%, ' + p.rep + ' ' + p.repPct + '%');
    const meta = el('div', 'mu-meta'); meta.appendChild(link([p.pollster, p.dates, p.sample].filter(Boolean).join(' · '), p.url));
    if (g) { const cut = new Date(d0(p.endDate).getTime() - 90 * 864e5).toISOString().slice(0, 10); const rec = g.filter((x) => String(x.endDate) >= cut);
      if (rec.length > 1) meta.appendChild(el('span', null, rec.length + '-poll avg ' + mg(rec.reduce((s, x) => s + x.demPct - x.repPct, 0) / rec.length))); }
    li.append(top, bar, meta); return li;
  }
  function drawPolls() {
    const site = S.site;
    bars($('avg-D'), average(site.polls_dem, DEM), 'var(--d)'); bars($('avg-R'), average(site.polls_gop, GOP), 'var(--r)');
    const pt = $('poll-tables'); pt.replaceChildren();
    pt.appendChild(table('Democratic primary polls', site.polls_dem, DEM)); pt.appendChild(table('Republican primary polls', site.polls_gop, GOP));
    pt.appendChild(el('p', 'note', '— means the pollster did not test that candidate. RV registered voters, LV likely voters, A adults.'));
    const mu = $('matchups'); mu.replaceChildren(); const groups = new Map();
    site.polls_general.filter((p) => p.dem && p.rep).forEach((p) => { const k = p.rep + ' vs ' + p.dem; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(p); });
    const pairs = [...groups.values()].map((g) => g.sort((a, b) => String(b.endDate).localeCompare(String(a.endDate)))).sort((a, b) => String(b[0].endDate).localeCompare(String(a[0].endDate)));
    if (!pairs.length) empty(mu, 'No checked head-to-head polls yet.', 'li');
    pairs.forEach((g) => mu.appendChild(matchup(g[0], g)));
  }

  // ---------- markets ----------
  function drawOdds() {
    const box = $('odds'); box.replaceChildren();
    const docs = S.site.odds.filter((o) => String(o.id).startsWith(S.market + '-'));
    if (!docs.length) { empty(box, 'Market prices will appear after the next update.'); return; }
    const grid = el('div', 'odds');
    docs.sort((a, b) => String(a.exchange).localeCompare(String(b.exchange))).forEach((o) => {
      const col = el('div'); col.appendChild(el('h3', null, o.exchange || o.id));
      const rows = (Array.isArray(o.rows) ? o.rows : []).filter((r) => r.pct >= 2).sort((a, b) => b.pct - a.pct);
      const ul = el('ul', 'list'); if (!rows.length) empty(ul, 'No one at 2% or more.', 'li');
      rows.forEach((r) => { const li = el('li'); li.appendChild(who(r.name, r.party, true)); li.appendChild(el('b', null, r.pct + '%')); ul.appendChild(li); });
      col.appendChild(ul); const m = el('p', 'note'); m.appendChild(link('As of ' + (o.asOf ? et(o.asOf) : 'unknown'), o.url)); col.appendChild(m); grid.appendChild(col);
    });
    box.appendChild(grid);
  }

  // ---------- candidates ----------
  function drawRoster() {
    const box = $('people'); box.replaceChildren(); const q = S.q;
    [['D', 'Democrats'], ['R', 'Republicans']].forEach(([p, label]) => {
      const people = S.site.roster.filter((x) => x.party === p && (!q || [x.name, x.role, x.note, x.status].join(' ').toLowerCase().includes(q)))
        .sort((a, b) => ((a.status === 'Out of the race') - (b.status === 'Out of the race')) || surname(a.name).localeCompare(surname(b.name)));
      const col = el('div'); const nOut = people.filter((x) => x.status === 'Out of the race').length;
      const h = el('div', 'phead sm ' + p); h.appendChild(el('h3', null, label + ' · ' + (people.length - nOut) + (nOut ? ' in the race, ' + nOut + ' out' : ''))); col.appendChild(h);
      const ul = el('ul', 'people'); let hdr = false; if (!people.length) empty(ul, 'No matches.', 'li');
      people.forEach((x) => {
        const out = x.status === 'Out of the race';
        if (out && !hdr) { hdr = true; ul.appendChild(el('li', 'outhdr', 'Out of the race')); }
        const li = el('li', out ? 'out' : null); const top = el('div', 'row');
        top.appendChild(who(x.name, p, true)); top.appendChild(el('span', 's', x.status));
        li.appendChild(top); li.appendChild(el('div', 'role', x.role));
        if (x.note) li.appendChild(el('p', null, x.note));
        ul.appendChild(li);
      });
      col.appendChild(ul); box.appendChild(col);
    });
  }

  // ---------- calendar ----------
  function drawCalendar() {
    const box = $('cal'); const shared = $('cal-shared'); box.replaceChildren(); shared.replaceChildren(); const cal = S.site.calendar;
    [['D', 'Democratic calendar (DNC)'], ['R', 'Republican calendar (RNC)']].forEach(([p, label]) => {
      const rows = cal.filter((r) => r.party === p && (r.order || 0) < 10).sort((a, b) => (a.order || 0) - (b.order || 0));
      const col = el('div'); const h = el('div', 'phead sm ' + p); h.appendChild(el('h3', null, label)); col.appendChild(h); const ol = el('ol', 'steps');
      rows.forEach((r) => { const li = el('li'); li.appendChild(el('span', 'num', r.order)); const b = el('div'); const t = el('div', 'row'); t.appendChild(el('b', null, r.state + (r.contest ? ' ' + String(r.contest).toLowerCase() : ''))); if (r.status) t.appendChild(el('span', 'tag', r.status)); b.appendChild(t); b.appendChild(el('div', 'when', r.dateLabel)); if (r.note) b.appendChild(el('p', null, r.note)); if (r.url) b.appendChild(link(r.source, r.url)); li.appendChild(b); ol.appendChild(li); });
      col.appendChild(ol); box.appendChild(col);
    });
    cal.filter((r) => (r.order || 0) >= 10).sort((a, b) => String(a.date).localeCompare(String(b.date))).forEach((r) => {
      const m = el('div', 'mile'); m.appendChild(el('b', null, r.state)); m.appendChild(el('div', 'when', r.dateLabel)); if (r.note) m.appendChild(el('p', null, r.note)); if (r.url) m.appendChild(link(r.source, r.url)); shared.appendChild(m);
    });
  }

  // ---------- one candidate's page ----------
  async function loadPerson(s) {
    if (!S.people[s]) {
      try { const r = await fetch('data/people/' + s + '.json', { cache: 'no-cache' }); S.people[s] = r.ok ? await r.json() : { highlights: [], coverage: [] }; }
      catch (e) { S.people[s] = { highlights: [], coverage: [] }; }
      S.people[s].staff = S.people[s].staff || [];
    }
    return S.people[s];
  }
  function marketTile(title, market, x) {
    const t = el('div', 'tile ' + x.party); t.appendChild(el('h3', null, title)); const dl = el('dl');
    ['kalshi', 'polymarket-us', 'predictit'].forEach((ex) => {
      const doc = S.site.odds.find((o) => o.id === market + '-' + ex);
      const row = doc && (doc.rows || []).find((r) => r.name === x.name);
      dl.appendChild(el('dt', null, doc ? doc.exchange : ex));
      dl.appendChild(el('dd', null, row ? row.pct + '%' : 'Not listed'));
    });
    t.appendChild(dl); return t;
  }
  function pollTile(x) {
    const t = el('div', 'tile ' + x.party); t.appendChild(el('h3', null, 'Primary polls'));
    const k = POLLKEY[x.name]; const src = x.party === 'D' ? S.site.polls_dem : S.site.polls_gop;
    const rows = k ? src.filter((p) => p.question !== 'general' && typeof p[k] === 'number').sort((a, b) => String(b.endDate).localeCompare(String(a.endDate))).slice(0, 3) : [];
    if (!rows.length) { t.appendChild(el('p', 'empty', 'Not included in the national primary polls we track.')); return t; }
    rows.forEach((p) => { const d = el('div', 'p'); d.appendChild(link(p.pollster + ' · ' + (p.dates || day(p.endDate)), p.url)); d.appendChild(el('b', null, p[k] + '%')); t.appendChild(d); });
    return t;
  }
  async function drawPerson(s) {
    const x = S.bySlug[s]; const main = $('person'); main.replaceChildren();
    if (!x) { main.appendChild(el('h1', null, 'Not found')); const p = el('p'); p.appendChild(document.createTextNode('No one by that name is on the list. ')); const a = el('a', null, 'See all candidates'); a.href = '#candidates'; p.appendChild(a); main.appendChild(p); return; }
    document.title = x.name + ' · 2028 POTUS Candidate Watch';
    const pn = x.party === 'D' ? 'Democrats' : 'Republicans';
    const crumb = el('div', 'crumb'); const c1 = el('a', null, 'Candidates'); c1.href = '#candidates'; crumb.append(c1, document.createTextNode(' / ' + pn + ' / ' + x.name)); main.appendChild(crumb);
    const head = el('section', 'chead ' + x.party); const left = el('div');
    left.appendChild(el('div', 'plabel', x.party === 'D' ? 'Democrat' : 'Republican'));
    left.appendChild(el('h1', null, x.name)); left.appendChild(el('div', 'role', x.role));
    if (x.note) left.appendChild(el('p', 'snote', x.note));
    const meta = el('div', 'src'); if (x.url) { meta.appendChild(document.createTextNode('Source: ')); meta.appendChild(link(x.source, x.url)); meta.appendChild(document.createTextNode(' · ')); }
    if (x.updated) meta.appendChild(document.createTextNode('Status updated ' + fmt(x.updated, { month: 'short', day: 'numeric', year: 'numeric' })));
    left.appendChild(meta); head.appendChild(left);
    const box = el('div', 'sbox'); box.appendChild(el('div', 'lbl', '2028 status')); box.appendChild(el('div', 'val', x.status || 'Not stated'));
    box.appendChild(el('p', null, "Based on the candidate's own public statements."));
    if (x.status === 'Out of the race' && (x.outStatement || x.outDate)) { const oq = el('div', 'outq'); oq.appendChild(el('b', null, 'Left the race' + (x.outDate ? ' ' + fmt(x.outDate, { month: 'short', day: 'numeric', year: 'numeric' }) : '') + ': ')); oq.appendChild(document.createTextNode((x.outStatement || '') + ' ')); if (x.outUrl) oq.appendChild(link(x.outSource || 'source', x.outUrl)); box.appendChild(oq); }
    head.appendChild(box); main.appendChild(head);

    const tiles = el('div', 'tiles');
    tiles.appendChild(marketTile("Markets: the party's nomination", x.party === 'D' ? 'dem' : 'gop', x));
    tiles.appendChild(marketTile('Markets: winning the presidency', 'winner', x));
    tiles.appendChild(pollTile(x)); main.appendChild(tiles);
    const asOf = (S.site.odds[0] || {}).asOf;
    main.appendChild(el('p', 'note', 'Market prices as of ' + (asOf ? et(asOf) : 'the latest update') + '. Kalshi and PredictIt: last trade. Polymarket US: displayed chance.'));

    const lay = el('div', 'layout'); lay.style.marginTop = '20px'; const col = el('div'); const rail = el('aside', 'rail');
    const st = el('section', 'block'); st.style.marginTop = '0'; const sh = el('div', 'sh'); sh.appendChild(el('h2', null, 'Stories')); const cnt = el('span', null, 'Loading…'); sh.appendChild(cnt); st.appendChild(sh); col.appendChild(st);
    lay.append(col, rail); main.appendChild(lay);

    const mine = (r) => names(r.candidate).includes(x.name);
    const sched = upcoming().filter(mine); const clips = newestClips().filter(mine);
    const h2h = S.site.polls_general.filter((p) => p.dem && p.rep && [p.dem, p.rep].some((v) => x.name === v || x.name.endsWith(' ' + v))).sort((a, b) => String(b.endDate).localeCompare(String(a.endDate)));
    const side = (title, items, emptyText, make, cls) => { const sec = el('section'); const h = el('div', 'sh'); h.appendChild(el('h2', null, title)); sec.appendChild(h); const ul = el('ul', cls || 'list'); if (!items.length) empty(ul, emptyText, 'li'); items.forEach((i) => ul.appendChild(make(i))); sec.appendChild(ul); rail.appendChild(sec); return ul; };
    const teamUl = side('Campaign team', [], 'Loading…', () => null);
    side('On the schedule', sched, 'Nothing on the schedule yet.', (r) => event(r, false));
    side('Watch', clips.slice(0, 6), 'No video logged yet.', (v) => clipItem(v, false));
    const covUl = side('Interviews, speeches and statements', [], 'Loading…', () => null);
    side('Head-to-head polls', h2h.slice(0, 4), 'No head-to-head polls with this candidate yet.', (p) => matchup(p), 'mu');

    const data = await loadPerson(s);
    if (location.hash.slice(1) !== s) return;
    cnt.textContent = data.highlights.length + (data.highlights.length === 1 ? ' story' : ' stories') + ' · newest first';
    if (!data.highlights.length) empty(st, 'No stories logged yet.');
    const days = new Map(); data.highlights.forEach((r) => { if (!days.has(r.date)) days.set(r.date, []); days.get(r.date).push(r); });
    days.forEach((list, d) => {
      const g = el('div', 'cday'); g.appendChild(el('h3', null, longDay(d))); const ul = el('ul', 'cstories');
      list.forEach((r) => { const li = el('li'); li.appendChild(pill(kindOf(r))); li.appendChild(el('h4', null, r.headline || '')); if (r.text) li.appendChild(el('p', null, r.text)); li.appendChild(link(r.source, r.url)); ul.appendChild(li); });
      g.appendChild(ul); st.appendChild(g);
    });
    teamUl.replaceChildren(); if (!data.staff.length) empty(teamUl, 'No staff or firms reported yet.', 'li');
    const staffItem = (r) => {
      const li = el('li'); const top = el('div');
      top.appendChild(el('b', null, r.name || r.firm || ''));
      if (r.status && r.status !== 'Confirmed') { top.appendChild(document.createTextNode(' ')); top.appendChild(el('span', 'tag', r.status)); }
      li.appendChild(top);
      const what = [r.title, r.name ? r.firm : ''].filter(Boolean).join(', ');
      if (what) li.appendChild(el('p', null, what));
      const src = el('div', 'src');
      if (r.left) src.appendChild(document.createTextNode('Left ' + day(r.left) + ' · ')); else if (r.date) src.appendChild(document.createTextNode('Reported ' + day(r.date) + ' · '));
      src.appendChild(link(r.source, r.url)); li.appendChild(src); return li;
    };
    const cur = data.staff.filter((r) => !r.left), former = data.staff.filter((r) => r.left);
    cur.forEach((r) => teamUl.appendChild(staffItem(r)));
    if (former.length) { teamUl.appendChild(el('li', 'tag', 'Former')); former.forEach((r) => teamUl.appendChild(staffItem(r))); }
    covUl.replaceChildren(); if (!data.coverage.length) empty(covUl, 'No coverage logged yet.', 'li');
    data.coverage.slice(0, 12).forEach((r) => covUl.appendChild(covItem(r, false)));
  }

  // ---------- routing ----------
  function route() {
    const h = decodeURIComponent(location.hash.slice(1));
    const isPerson = h && !SECTIONS.includes(h);
    $('front').hidden = !!isPerson; $('person').hidden = !isPerson;
    document.querySelectorAll('[data-nav]').forEach((a) => a.classList.toggle('on', a.dataset.nav === (isPerson ? 'candidates' : (h || 'today'))));
    if (isPerson) { drawPerson(h); window.scrollTo(0, 0); }
    else { document.title = '2028 POTUS Candidate Watch'; const t = h && $(h); if (t) requestAnimationFrame(() => t.scrollIntoView()); else window.scrollTo(0, 0); }
  }

  function wire() {
    document.querySelectorAll('[data-market]').forEach((b) => b.addEventListener('click', () => { S.market = b.dataset.market; pressed('[data-market]', 'data-market', S.market); drawOdds(); }));
    $('day').addEventListener('change', (e) => { S.day = e.target.value; drawToday(); });
    $('who').addEventListener('change', (e) => { S.who = e.target.value; S.vidAll = false; drawClips(); });
    $('q').addEventListener('input', (e) => { S.q = e.target.value.trim().toLowerCase(); drawRoster(); });
    window.addEventListener('hashchange', route);
  }

  async function start() {
    wire();
    try { const r = await fetch('data/site.json', { cache: 'no-cache' }); if (!r.ok) throw new Error(r.status); S.site = await r.json(); }
    catch (e) { $('edition').textContent = 'Data unavailable'; empty($('col-D'), 'The data could not be loaded. Please try again in a few minutes.'); return; }
    const s = S.site;
    s.roster.forEach((x) => { S.byName[x.name] = x; S.bySlug[slug(x.name)] = x; });
    $('edition').textContent = 'Updated ' + (s.edition || (s.asOf ? day(s.asOf) : '')) + (s.nextUpdate ? ' · Next update ' + s.nextUpdate : '');
    $('preview-note').hidden = !s.preview;
    $('built').textContent = 'Site last rebuilt ' + et(s.built) + '.';
    $('day').replaceChildren(...s.days.map((d, i) => new Option((i === 0 ? 'Latest, ' : '') + fmt(d.date, { weekday: 'short', month: 'short', day: 'numeric' }) + ' (' + d.highlights + ')', d.date)));
    drawToday(); drawRail(); drawSchedule(); drawClips(); drawPolls(); drawOdds(); drawRoster(); drawCalendar();
    route();
  }
  start();
})();
