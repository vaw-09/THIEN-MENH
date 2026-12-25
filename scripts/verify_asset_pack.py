#!/usr/bin/env python3
import argparse,hashlib,json,struct
from pathlib import Path
def sha(b):return hashlib.sha256(b).hexdigest()
def main():
 p=argparse.ArgumentParser();p.add_argument('--manifest',default='dist/THIEN_MENH_AAA_ASSETS_V1.manifest.json');a=p.parse_args();mp=Path(a.manifest);m=json.loads(mp.read_text());b=(mp.parent/m['pack_file']).read_bytes()
 assert len(b)==m['pack_bytes'] and sha(b)==m['pack_sha256'],'pack size or hash mismatch'
 assert b[:8]==b'TMASSET1','bad magic';v,n=struct.unpack('<II',b[8:16]);assert v==1 and n==m['entry_count'],'header mismatch'
 spans=[]
 for e in m['entries']:
  s=e['offset'];t=e['end_offset_exclusive'];assert s%m['alignment']==0 and s>=16 and t==s+e['length'] and t<=len(b),'bad offset '+e['path'];assert sha(b[s:t])==e['sha256'],'bad hash '+e['path'];spans.append((s,t,e['path']))
 spans.sort()
 for x,y in zip(spans,spans[1:]):assert x[1]<=y[0],'overlap '+x[2]+' / '+y[2]
 print(json.dumps({'ok':True,'bytes':len(b),'verified_assets':len(spans),'sha256':m['pack_sha256']}))
if __name__=='__main__':main()
