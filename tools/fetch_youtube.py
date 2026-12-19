#!/usr/bin/env python3
"""Read the tracker's YouTube channel feeds and keep a running 48-hour list.

YouTube's free channel feeds show only each channel's latest 15 uploads, and
busy channels post 15 in a few hours. So this runs every 30 minutes and ADDS
new uploads to feeds/youtube-items.json instead of replacing it.

Reads feeds/youtube.json; writes feeds/youtube-items.json:
  {asOf, hours, channels: [{id, name, ok, error?, fails, lastOk?, newest?, gap?}],
   items: [{channel, title, link, published, description}]}
gap = {from, to} means more than 15 uploads may have come out between two
checks (the oldest upload in the feed was newer than the newest one seen
before), so uploads published between from and to may be missing. It stays
for 48 hours.

  python3 tools/fetch_youtube.py            update feeds/youtube-items.json
  python3 tools/fetch_youtube.py --dry-run  print a report only
"""
import concurrent.futures
import datetime as dt
import json
import os
import sys
import urllib.request
import xml.etree.ElementTree as ET

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LIST = os.path.join(ROOT, 'feeds', 'youtube.json')
OUT = os.path.join(ROOT, 'feeds', 'youtube-items.json')
UA = 'Mozilla/5.0 (compatible; 2028-candidate-watch feed reader; +https://github.com/minc-project/2028-candidate-watch)'
A = '{http://www.w3.org/2005/Atom}'
M = '{http://search.yahoo.com/mrss/}'
HOURS = 48


def iso(d):
    return d.astimezone(dt.timezone.utc).replace(microsecond=0).isoformat().replace('+00:00', 'Z')


def when(s):
    return dt.datetime.fromisoformat(s.replace('Z', '+00:00'))


def fetch(ch):
    req = urllib.request.Request(ch['url'], headers={'User-Agent': UA})
    try:
        with urllib.request.urlopen(req, timeout=25) as r:
            root = ET.fromstring(r.read(5_000_000))
    except Exception as e:  # noqa: BLE001
        return ch, None, f'{type(e).__name__}: {e}'[:200]
    out = []
    for e in root.findall(A + 'entry'):
        link = ''
        for l in e.findall(A + 'link'):
            if l.get('rel', 'alternate') == 'alternate':
                link = l.get('href', '')
        pub = e.findtext(A + 'published')
        if not (link and pub):
            continue
        desc = (e.findtext(M + 'group/' + M + 'description') or '').strip()
        out.append({'channel': ch['id'], 'title': (e.findtext(A + 'title') or '').strip(),
                    'link': link, 'published': iso(when(pub)), 'description': desc[:600]})
    return ch, out, None


def main():
    dry = '--dry-run' in sys.argv
    chans = json.load(open(LIST))['channels']
    old = {'channels': [], 'items': []}
    if os.path.exists(OUT):
        old = json.load(open(OUT))
    prev = {c['id']: c for c in old.get('channels', [])}
    items = {i['link']: i for i in old.get('items', [])}
    now = dt.datetime.now(dt.timezone.utc)
    report = []
    with concurrent.futures.ThreadPoolExecutor(8) as ex:
        for ch, got, err in ex.map(fetch, chans):
            p = prev.get(ch['id'], {})
            row = {'id': ch['id'], 'name': ch['name']}
            if err:
                row.update(ok=False, error=err, fails=p.get('fails', 0) + 1)
                for k in ('lastOk', 'newest', 'gap'):
                    if p.get(k):
                        row[k] = p[k]
            else:
                row.update(ok=True, fails=0, lastOk=iso(now))
                for i in got:
                    items[i['link']] = i
                if got:
                    newest = max(i['published'] for i in got)
                    oldest = min(i['published'] for i in got)
                    row['newest'] = max(newest, p.get('newest', newest))
                    if p.get('newest') and len(got) >= 15 and oldest > p['newest']:
                        row['gap'] = {'from': p['newest'], 'to': oldest}
                    elif p.get('gap') and when(p['gap']['to']) > now - dt.timedelta(hours=HOURS):
                        row['gap'] = p['gap']
            report.append(row)
    cutoff = now - dt.timedelta(hours=HOURS)
    keep = sorted((i for i in items.values() if when(i['published']) >= cutoff),
                  key=lambda i: i['published'], reverse=True)
    print(f"{sum(r['ok'] for r in report)}/{len(report)} channels loaded, {len(keep)} uploads in the last {HOURS} hours")
    for r in report:
        n = sum(1 for i in keep if i['channel'] == r['id'])
        print(f"{'OK ' if r['ok'] else 'ERR'} {r['id']:<15} {n:>3} kept  newest {r.get('newest', '-'):<21} {r.get('error', '')} {('GAP ' + r['gap']['from'] + ' to ' + r['gap']['to']) if r.get('gap') else ''}")
    if dry:
        return
    with open(OUT, 'w') as f:
        json.dump({'asOf': iso(now), 'hours': HOURS, 'channels': report, 'items': keep},
                  f, indent=0, ensure_ascii=False)
        f.write('\n')


if __name__ == '__main__':
    main()
