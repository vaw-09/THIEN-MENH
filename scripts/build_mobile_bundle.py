#!/usr/bin/env python3
"""Build a compact Android WebView payload from the generated production asset set."""
import argparse
import json
import shutil
from pathlib import Path
from PIL import Image

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--source', default='public')
    parser.add_argument('--out', default='dist/android-web')
    parser.add_argument('--texture-size', type=int, default=1024)
    args = parser.parse_args()
    source, out = Path(args.source), Path(args.out)
    if not (source / 'index.html').is_file():
        raise SystemExit('Public web root is missing index.html.')
    if args.texture_size not in (512, 1024, 2048):
        raise SystemExit('Texture size must be 512, 1024 or 2048.')
    if out.exists():
        shutil.rmtree(out)
    out.mkdir(parents=True)

    generated = []
    for path in source.rglob('*'):
        if not path.is_file():
            continue
        relative = path.relative_to(source)
        if relative.parts[:2] == ('aaa-assets', 'preview') or path.name in ('preview.html', 'preview.js'):
            continue
        if path.name.endswith('_4k.png'):
            image = Image.open(path).convert('RGB')
            image.thumbnail((args.texture_size, args.texture_size), Image.Resampling.LANCZOS)
            mobile_dir = out / 'aaa-assets' / 'textures' / 'mobile'
            mobile_dir.mkdir(parents=True, exist_ok=True)
            target = mobile_dir / (path.stem.replace('_4k', '') + '_' + str(args.texture_size) + '.webp')
            try:
                # Keep normal and ORM data maps lossless; base color can use high-quality lossy WebP.
                data_map = '_normal_' in path.name or '_orm_' in path.name
                image.save(target, 'WEBP', quality=88, method=6, lossless=data_map)
            except (OSError, ValueError):
                target = target.with_suffix('.png')
                image.save(target, 'PNG', optimize=True)
            generated.append('/aaa-assets/textures/mobile/' + target.name)
            continue
        target = out / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(path, target)

    catalog_path = out / 'aaa-assets' / 'catalog.json'
    if catalog_path.is_file():
        catalog = json.loads(catalog_path.read_text(encoding='utf-8'))
        catalog['runtime_profile'] = 'android-mobile'
        catalog['mobile_texture_size'] = args.texture_size
        catalog['mobile_texture_files'] = generated
        catalog['source_texture_files_omitted'] = True
        catalog_path.write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')

    files = [p for p in out.rglob('*') if p.is_file()]
    total = sum(p.stat().st_size for p in files)
    build = {
        'game': 'THIÊN MỆNH',
        'profile': 'android-mobile',
        'texture_size': args.texture_size,
        'file_count': len(files),
        'bytes': total,
        'mobile_textures': len(generated),
        'desktop_4k_textures_included': False,
        'generated_from': str(source)
    }
    (out / 'build-info.json').write_text(json.dumps(build, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(json.dumps(build, ensure_ascii=False))

if __name__ == '__main__':
    main()
