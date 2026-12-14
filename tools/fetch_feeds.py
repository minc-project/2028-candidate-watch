#!/usr/bin/env python3
"""Read the tracker's RSS and Substack feeds and save recent items.

Reads feeds/list.json (a copy of the active feeds in the dashboard) and writes
feeds/items.json:
  {asOf, hours, feeds: [{id, name, kind, url, ok, error?, status?, items, newest?}],
   items: [{feed, title, link, published}]}
Only titles, links and dates are kept, never article text or summaries.
Items older than --hours (default 48) are dropped.

  python3 tools/fetch_feeds.py            write feeds/items.json
  python3 tools/fetch_feeds.py --dry-run  print a per-feed report only
"""
import concurrent.futures
import datetime as dt
import email.utils
import json
import os
import sys
import urllib.request
import xml.etree.ElementTree as ET

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LIST = os.path.join(ROOT, 'feeds', 'list.json')
OUT = os.path.join(ROOT, 'feeds', 'items.json')
UA = 'Mozilla/5.0 (compatible; 2028-candidate-watch feed reader; +https://github.com/minc-project/2028-candidate-watch)'
ATOM = '{http://www.w3.org/2005/Atom}'


def parse_date(s):
    if not s:
        return None
    s = s.strip()
    try:
        d = email.utils.parsedate_to_datetime(s)
    except (TypeError, ValueError):
        d = None
    if d is None:
        try:
            d = dt.datetime.fromisoformat(s.replace('Z', '+00:00'))
        except ValueError:
            return None
    if d.tzinfo is None:
        d = d.replace(tzinfo=dt.timezone.utc)
    return d.astimezone(dt.timezone.utc)


def text(el, *names):
    for n in names:
        x = el.find(n)
        if x is not None and (x.text or '').strip():
            return x.text.strip()
    return ''


def parse(body):
    root = ET.fromstring(body)
    out = []
    for it in root.iter('item'):  # RSS 2.0
        out.append((text(it, 'title'), text(it, 'link', 'guid'),
                    parse_date(text(it, 'pubDate', '{http://purl.org/dc/elements/1.1/}date'))))
    for it in root.iter(ATOM + 'entry'):  # Atom
        link = ''
        for l in it.findall(ATOM + 'link'):
            if l.get('rel', 'alternate') == 'alternate' and l.get('href'):
                link = l.get('href')
                break
        out.append((text(it, ATOM + 'title'), link,
                    parse_date(text(it, ATOM + 'published', ATOM + 'updated'))))
    return out


def fetch(feed):
    req = urllib.request.Request(feed['url'], headers={'User-Agent': UA, 'Accept': 'application/rss+xml, application/atom+xml, application/xml, text/xml, */*'})
    try:
        with urllib.request.urlopen(req, timeout=25) as r:
            body = r.read(5_000_000)
            status = r.status
    except Exception as e:  # noqa: BLE001
        return feed, None, f'{type(e).__name__}: {e}'[:200], getattr(e, 'code', None)
    try:
        return feed, parse(body), None, status
    except ET.ParseError as e:
        return feed, None, f'not a feed (XML error: {e})'[:200], status


def main():
    dry = '--dry-run' in sys.argv
    hours = 48
    if '--hours' in sys.argv:
        hours = int(sys.argv[sys.argv.index('--hours') + 1])
    feeds = json.load(open(LIST))['feeds']
    now = dt.datetime.now(dt.timezone.utc).replace(microsecond=0)
    cutoff = now - dt.timedelta(hours=hours)
    report, items = [], []
    with concurrent.futures.ThreadPoolExecutor(8) as ex:
        for feed, parsed, err, status in ex.map(fetch, feeds):
            row = {k: feed[k] for k in ('id', 'name', 'kind', 'url')}
            row['ok'] = err is None
            if status:
                row['status'] = status
            if err:
                row['error'] = err
                row['items'] = 0
            else:
                dated = [p for p in parsed if p[2]]
                recent = [p for p in dated if p[2] >= cutoff and p[0] and p[1]]
                row['items'] = len(recent)
                if dated:
                    row['newest'] = max(p[2] for p in dated).isoformat().replace('+00:00', 'Z')
                if parsed and not dated:
                    row['error'] = 'feed has items but no dates'
                for t, l, d in recent:
                    items.append({'feed': feed['id'], 'title': t, 'link': l,
                                  'published': d.isoformat().replace('+00:00', 'Z')})
            report.append(row)
    report.sort(key=lambda r: r['id'])
    items.sort(key=lambda i: i['published'], reverse=True)
    ok = sum(r['ok'] for r in report)
    print(f'{ok}/{len(report)} feeds loaded, {len(items)} items in the last {hours} hours')
    for r in report:
        print(f"{'OK ' if r['ok'] else 'ERR'} {r['id']:<26} {r['items']:>3} items  newest {r.get('newest', '-'):<21} {r.get('error', '')}")
    if dry:
        return
    with open(OUT, 'w') as f:
        json.dump({'asOf': now.isoformat().replace('+00:00', 'Z'), 'hours': hours,
                   'feeds': report, 'items': items}, f, indent=0, ensure_ascii=False)
        f.write('\n')


if __name__ == '__main__':
    main()
