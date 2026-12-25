#!/usr/bin/env python3
import argparse,hashlib,json,struct
from pathlib import Path
def sha(b):return hashlib.sha256(b).hexdigest()
def main():
 p=argparse.ArgumentParser();p.add_argument('--source',default='public/aaa-assets');p.add_argument('--out',default='dist');p.add_argument('--alignment',type=int,default=4096);a=p.parse_args();src=Path(a.source);out=Path(a.out);out.mkdir(parents=True,exist_ok=True)
 files=sorted(x for x in src.rglob('*') if x.is_file());payload=bytearray(b'TMASSET1'+struct.pack('<II',1,len(files)));entries=[]
 align=lambda v:((v+a.alignment-1)//a.alignment)*a.alignment
 for f in files:
  data=f.read_bytes();off=align(len(payload));payload.extend(b'\0'*(off-len(payload)));rel=f.relative_to(src).as_posix()
  entries.append({'asset_id':rel.rsplit('.',1)[0].replace('/','_').replace('-','_'),'path':rel,'offset':off,'length':len(data),'end_offset_exclusive':off+len(data),'alignment':a.alignment,'sha256':sha(data),'format':f.suffix.lower().lstrip('.')});payload.extend(data)
 pack=out/'THIEN_MENH_AAA_ASSETS_V1.tpak';pack.write_bytes(payload);m={'format':'THIEN-MENH-TPAK','version':1,'header_bytes':16,'alignment':a.alignment,'offset_convention':'absolute byte offset from start of pack; end offset exclusive','pack_file':pack.name,'pack_bytes':len(payload),'pack_sha256':sha(payload),'entry_count':len(entries),'entries':entries}
 (out/'THIEN_MENH_AAA_ASSETS_V1.manifest.json').write_text(json.dumps(m,ensure_ascii=False,indent=2)+'\n',encoding='utf-8');print(json.dumps({'pack_bytes':len(payload),'assets':len(entries),'sha256':m['pack_sha256']}))
if __name__=='__main__':main()
