#!/usr/bin/env python3
"""Test only: fetch the prediction-market sources and print what comes back. Writes nothing."""
import json, re, urllib.request

UA = {'User-Agent': 'Mozilla/5.0 (2028-candidate-watch odds bot)', 'Accept': 'application/json, text/html'}

def get(url):
    try:
        req = urllib.request.Request(url, headers=UA)
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.status, r.headers.get('content-type', ''), r.read().decode('utf-8', 'replace')
    except urllib.error.HTTPError as e:
        return e.code, '', e.read().decode('utf-8', 'replace')[:300]
    except Exception as e:
        return 'ERR', '', repr(e)

for ev in ['KXPRESNOMD-28', 'KXPRESNOMR-28', 'KXPRESPERSON-28']:
    s, ct, b = get(f'https://api.elections.kalshi.com/trade-api/v2/events/{ev}?with_nested_markets=true')
    print('KALSHI', ev, s)
    try:
        ms = json.loads(b)['event']['markets']
        rows = sorted(((m.get('yes_sub_title'), m.get('last_price_dollars'), m.get('status')) for m in ms), key=lambda x: -float(x[1] or 0))
        print('  markets:', len(ms), 'keys sample:', sorted(ms[0].keys())[:40])
        for r in rows[:8]: print('  ', r)
    except Exception as e:
        print('  parse fail', e, b[:300])

s, ct, b = get('https://www.predictit.org/api/marketdata/all/')
print('PREDICTIT', s)
try:
    mk = {m['id']: m for m in json.loads(b)['markets']}
    for i in (8153, 8152, 8171):
        m = mk.get(i); print('  ', i, m and m['name'], m and m['url'])
        if m:
            for c in sorted(m['contracts'], key=lambda c: -(c.get('lastTradePrice') or 0))[:6]:
                print('     ', c['name'], c.get('lastTradePrice'), c.get('status'))
except Exception as e:
    print('  parse fail', e, b[:300])

for slug in ['uspres-nom-dem-2028', 'uspres-nom-rep-2028', 'usp-2028-11-07']:
    for url in [f'https://gateway.polymarket.us/v1/events/slug/{slug}',
                f'https://gateway.polymarket.us/v1/event/slug/{slug}',
                f'https://gateway.polymarket.us/v1/events?slug={slug}',
                f'https://polymarket.us/event/{slug}']:
        s, ct, b = get(url)
        print('POLYUS', url, s, ct[:40], len(b))
        if s == 200 and 'json' in ct:
            print('   ', b[:1500])
        elif s == 200:
            m = re.search(r'<script id="__NEXT_DATA__"[^>]*>(.*?)</script>', b, re.S)
            print('    next_data:', bool(m), (m.group(1)[:800] if m else ''))
            pc = re.findall(r'(\d{1,2}(?:\.\d)?)%', b)
            print('    pct strings found:', pc[:20])
