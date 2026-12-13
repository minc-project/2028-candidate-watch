#!/usr/bin/env python3
"""Refresh the prediction-market odds in data/site.json from the exchanges' public data.

Runs on GitHub's scheduler (.github/workflows/odds.yml); no Claude run is involved.
Sources (all public, no sign-in):
  Kalshi        api.elections.kalshi.com events KXPRESNOMD-28 / KXPRESNOMR-28 / KXPRESPERSON-28
                pct = last trade (last_price_dollars x 100)
  Polymarket US gateway.polymarket.us events uspres-nom-dem-2028 / uspres-nom-rep-2028 / usp-2028-11-07
                pct = the chance polymarket.us displays, which is the Yes price shown on the page
                (bestAskQuote; checked against the live page Dec 13, 2026)
  PredictIt     www.predictit.org/api/marketdata/all  markets 8153 / 8152 / 8171
                pct = last trade (lastTradePrice x 100)
Rows: every candidate at 1% or more, names spelled as on the site's candidate list.
A doc is replaced only when the new copy is complete and newer; a source that fails
keeps its previous doc (its asOf shows its age).

Usage: python3 tools/fetch_odds.py [--dry-run]
Prints one line per doc; exits 1 if every source failed.
"""
import datetime, json, os, re, sys, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = os.path.join(ROOT, 'data', 'site.json')
UA = {'User-Agent': '2028-candidate-watch odds bot (github.com/minc-project)', 'Accept': 'application/json'}
MIN_ROWS = 3  # a market with fewer rows at 1%+ is treated as a failed read

KALSHI = {'dem': 'KXPRESNOMD-28', 'gop': 'KXPRESNOMR-28', 'winner': 'KXPRESPERSON-28'}
KALSHI_URL = {'dem': 'https://kalshi.com/markets/kxpresnomd', 'gop': 'https://kalshi.com/markets/kxpresnomr',
              'winner': 'https://kalshi.com/markets/kxpresperson'}
POLY = {'dem': 'uspres-nom-dem-2028', 'gop': 'uspres-nom-rep-2028', 'winner': 'usp-2028-11-07'}
PREDICTIT = {'dem': 8153, 'gop': 8152, 'winner': 8171}
EXCH_SLUG = {'Kalshi': 'kalshi', 'Polymarket US': 'polymarket-us', 'PredictIt': 'predictit'}


def get(url):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=40) as r:
        return json.loads(r.read())


def now():
    return datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:00Z')


def pct(x):
    v = round(float(x) * 100, 1)
    return int(v) if v == int(v) else v


def norm(name):
    return re.sub(r'\s+', ' ', name.replace('.', ' ').replace(',', ' ')).strip().lower()


class Names:
    """Spell names as the site's candidate list does; give the roster party."""
    def __init__(self, roster):
        self.by_norm = {norm(r['name']).replace(' ', ''): r for r in roster}
        self.roster = roster

    # one spelling per person across exchanges for people not on the candidate list
    ALIASES = {'donaldjtrump': 'Donald Trump', 'mtaylorgreene': 'Marjorie Taylor Greene',
               'stephenasmith': 'Stephen A. Smith'}

    def match(self, name):
        key = norm(name).replace(' ', '')
        if key in self.ALIASES:
            return {'name': self.ALIASES[key], 'party': None}
        if key in self.by_norm:                       # J.D. Vance -> JD Vance
            return self.by_norm[key]
        toks = norm(name).split()
        if len(toks) >= 2 and len(toks[0]) == 1:      # A. Ocasio-Cortez -> Alexandria Ocasio-Cortez
            last = ' '.join(toks[1:])
            hits = [r for r in self.roster
                    if norm(r['name']).split()[0][:1] == toks[0] and norm(r['name']).endswith(' ' + last)]
            if len(hits) == 1:
                return hits[0]
        return None

    def row(self, name, market, value):
        r = self.match(name)
        party = r['party'] if r and r.get('party') else {'dem': 'D', 'gop': 'R'}.get(market, '')
        return {'name': r['name'] if r else name.strip(), 'party': party, 'pct': value}


def finish(market, exchange, url, price_type, rows, extra=None):
    rows = [r for r in rows if r['pct'] >= 1]
    rows.sort(key=lambda r: (-r['pct'], r['name']))
    if len(rows) < MIN_ROWS:
        raise ValueError(f'only {len(rows)} rows at 1%+')
    doc = {'market': market, 'exchange': exchange, 'url': url, 'priceType': price_type,
           'asOf': now(), 'rows': rows, 'id': f'{market}-{EXCH_SLUG[exchange]}'}
    if extra:
        doc.update(extra)
    return doc


def kalshi(market, names):
    ev = get(f'https://api.elections.kalshi.com/trade-api/v2/events/{KALSHI[market]}?with_nested_markets=true')
    rows = [names.row(m['yes_sub_title'], market, pct(m['last_price_dollars']))
            for m in ev['event']['markets']
            if m.get('status') == 'active' and m.get('yes_sub_title') and m.get('last_price_dollars')]
    return finish(market, 'Kalshi', KALSHI_URL[market], 'last trade', rows)


def polymarket(market, names):
    ev = get(f'https://gateway.polymarket.us/v1/events/slug/{POLY[market]}')['event']
    rows = []
    for m in ev['markets']:
        if m.get('hidden') or m.get('closed') or not m.get('active'):
            continue
        ask = (m.get('bestAskQuote') or {}).get('value')
        if ask is None:
            ask = next((s.get('quote', {}).get('value') for s in m.get('marketSides') or []
                        if s.get('long') and s.get('description') == 'Yes'), None)
        if ask is None:
            continue
        rows.append(names.row(m.get('titleShort') or m.get('title'), market, pct(ask)))
    return finish(market, 'Polymarket US', f'https://polymarket.us/event/{POLY[market]}',
                  'displayed chance', rows)


def predictit(market, names, cache={}):
    if 'all' not in cache:
        cache['all'] = {m['id']: m for m in get('https://www.predictit.org/api/marketdata/all/')['markets']}
    m = cache['all'][PREDICTIT[market]]
    rows = [names.row(c['name'], market, pct(c['lastTradePrice']))
            for c in m['contracts'] if c.get('status') == 'Open' and c.get('lastTradePrice') is not None]
    return finish(market, 'PredictIt', m['url'], 'last trade', rows)


def main():
    dry = '--dry-run' in sys.argv
    with open(SITE) as f:
        site = json.load(f)
    names = Names(site.get('roster') or [])
    current = {o.get('id'): o for o in site.get('odds') or []}
    new, failed = {}, []
    for fn in (kalshi, polymarket, predictit):
        for market in ('dem', 'gop', 'winner'):
            try:
                doc = fn(market, names)
            except Exception as e:
                failed.append(f'{fn.__name__} {market}: {type(e).__name__}: {e}')
                continue
            old = current.get(doc['id'])
            if old and str(old.get('asOf', '')) >= doc['asOf']:
                print(f"{doc['id']}: kept (site copy is as new)")
                continue
            new[doc['id']] = doc
            top = ', '.join(f"{r['name']} {r['pct']}" for r in doc['rows'][:5])
            was = ', '.join(f"{r['name']} {r['pct']}" for r in (old or {}).get('rows', [])[:5])
            print(f"{doc['id']}: {len(doc['rows'])} rows, asOf {doc['asOf']} | now: {top} | was ({(old or {}).get('asOf')}): {was}")
    for f_ in failed:
        print('FAILED', f_)
    if dry:
        for d in new.values():
            print(json.dumps(d, ensure_ascii=False))
        print('dry run: nothing written')
    elif new:
        out, seen = [], set()
        for o in site.get('odds') or []:
            out.append(new.get(o.get('id'), o))
            seen.add(o.get('id'))
        out += [d for k, d in new.items() if k not in seen]
        site['odds'] = out
        with open(SITE, 'w') as f:
            json.dump(site, f, ensure_ascii=False, separators=(',', ':'))
        print(f'wrote {len(new)} odds docs to data/site.json')
    if failed and not new:
        sys.exit(1)


if __name__ == '__main__':
    main()
