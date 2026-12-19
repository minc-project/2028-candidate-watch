import json, urllib.request, datetime as dt, xml.etree.ElementTree as ET
A='{http://www.w3.org/2005/Atom}'; Y='{http://www.youtube.com/xml/schemas/2015}'
now=dt.datetime.now(dt.timezone.utc)
for f in json.load(open('feeds/list.json'))['feeds']:
    if not f['id'].startswith('yt-'): continue
    try:
        root=ET.fromstring(urllib.request.urlopen(urllib.request.Request(f['url'],headers={'User-Agent':'Mozilla/5.0'}),timeout=25).read())
        ts=sorted(dt.datetime.fromisoformat(e.findtext(A+'published')) for e in root.findall(A+'entry'))
        span=(ts[-1]-ts[0]).total_seconds()/3600
        print(f"OK  {f['id']:<15} title={root.findtext(A+'title')!r} id=UC{root.findtext(Y+'channelId')} n={len(ts)} oldest={ts[0]:%m-%d %H:%M}Z newest={ts[-1]:%m-%d %H:%M}Z span={span:.1f}h per_hour={len(ts)/max(span,0.1):.1f}")
    except Exception as e: print(f"ERR {f['id']:<15} {type(e).__name__}: {e}")
