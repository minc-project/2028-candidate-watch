#!/usr/bin/env python3
"""Test only: show Polymarket US market fields. Writes nothing."""
import json, urllib.request
UA = {'User-Agent': 'Mozilla/5.0 (2028-candidate-watch odds bot)', 'Accept': 'application/json'}
def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30) as r:
        return json.loads(r.read())
ev = get('https://gateway.polymarket.us/v1/events/slug/uspres-nom-dem-2028')['event']
print('event keys:', sorted(ev.keys()))
ms = ev['markets']
m = dict(ms[0]); m.pop('description', None)
print('market 0 full:', json.dumps(m)[:4000])
print('n markets:', len(ms))
for m in ms[:25]:
    small = {k: v for k, v in m.items() if not isinstance(v, (dict, list)) and k not in ('description', 'image', 'question', 'endDate', 'startDate', 'createdAt', 'gameStartTime', 'category')}
    print(json.dumps(small)[:600])
    for k, v in m.items():
        if isinstance(v, (dict, list)) and k not in ('outcomes',):
            print('   ', k, json.dumps(v)[:400])
slug = ms[0]['slug']
for path in [f'/v1/markets/{slug}/bbo', f'/v1/markets/slug/{slug}', f'/v1/markets/{slug}/book']:
    try: print(path, json.dumps(get('https://gateway.polymarket.us' + path))[:800])
    except Exception as e: print(path, 'ERR', e)
