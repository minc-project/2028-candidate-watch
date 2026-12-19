import json, urllib.request, xml.etree.ElementTree as ET
A='{http://www.w3.org/2005/Atom}'; Y='{http://www.youtube.com/xml/schemas/2015}'
for f in json.load(open('feeds/list.json'))['feeds']:
    if not f['id'].startswith('yt-'): continue
    try:
        r=urllib.request.urlopen(urllib.request.Request(f['url'],headers={'User-Agent':'Mozilla/5.0'}),timeout=25)
        root=ET.fromstring(r.read())
        print(f"OK  {f['id']:<16} title={root.findtext(A+'title')!r} channelId=UC{root.findtext(Y+'channelId')} entries={len(root.findall(A+'entry'))}")
    except Exception as e: print(f"ERR {f['id']:<16} {type(e).__name__}: {e}")
