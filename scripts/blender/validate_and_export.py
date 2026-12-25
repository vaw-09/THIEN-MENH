#!/usr/bin/env python3
"""Artist hand-off validator. Run with Blender: blender -b hero.blend --python this_file.py -- --output hero.glb --report report.json"""
import argparse
import json
import sys
from pathlib import Path
import bpy

def arguments():
    raw = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument('--asset-id', required=True)
    parser.add_argument('--profile', choices=['hero', 'creature', 'boss'], default='hero')
    parser.add_argument('--output', required=True)
    parser.add_argument('--report', default='art-validation.json')
    parser.add_argument('--minimum-highpoly-faces', type=int, default=200000)
    return parser.parse_args(raw)

def main():
    args = arguments()
    errors, warnings = [], []
    collections = {c.name for c in bpy.data.collections}
    meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    armatures = [o for o in bpy.context.scene.objects if o.type == 'ARMATURE']
    actions = {a.name for a in bpy.data.actions}
    highpoly = [o for o in meshes if o.name.startswith('HP_') or any(c.name == 'TM_HIGH_POLY' for c in o.users_collection)]
    highpoly_faces = sum(len(o.data.polygons) for o in highpoly)
    if not meshes:
        errors.append('No mesh objects found.')
    if not armatures:
        errors.append('No armature found.')
    if not {'TM_LOD0', 'TM_LOD1'}.issubset(collections):
        errors.append('TM_LOD0 and TM_LOD1 collections are required; add TM_LOD2/TM_LOD3 for full delivery.')
    if 'TM_HIGH_POLY' not in collections and not highpoly:
        errors.append('High-poly source collection TM_HIGH_POLY is missing.')
    elif highpoly_faces < args.minimum_highpoly_faces:
        warnings.append('High-poly face count is below the review target; this does not prove sculpt quality.')

    bone_names = {b.name.lower() for arm in armatures for b in arm.data.bones}
    for token in ['root', 'pelvis', 'spine', 'chest', 'neck', 'head']:
        if not any(token in name for name in bone_names):
            errors.append('Required deform bone is missing: ' + token)

    if args.profile == 'hero':
        keys = {key.name.lower() for obj in meshes if obj.data.shape_keys for key in obj.data.shape_keys.key_blocks}
        for token in ['blink', 'jaw_open', 'brow', 'smile', 'frown']:
            if not any(token in key for key in keys):
                errors.append('Facial blendshape family is missing: ' + token)
        for collection in ['TM_HAIR', 'TM_CLOTH']:
            if collection not in collections:
                errors.append('Required secondary-motion collection is missing: ' + collection)
        for action in ['TM_Idle', 'TM_Walk', 'TM_Run', 'TM_Sword_Combo_01']:
            if action not in actions:
                errors.append('Required animation action is missing: ' + action)
    if not any(name.startswith('TM_MOCAP_') for name in actions):
        warnings.append('No TM_MOCAP_* action found; source performer capture and retarget provenance must be attached separately.')

    if errors:
        result = {'asset_id': args.asset_id, 'profile': args.profile, 'ok': False, 'errors': errors, 'warnings': warnings}
        Path(args.report).write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        print(json.dumps(result, ensure_ascii=False, indent=2))
        raise SystemExit(1)

    output = Path(args.output)
    output.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=str(output), export_format='GLB', export_apply=True,
        export_animations=True, export_skins=True, export_morph=True,
        export_image_format='AUTO', export_yup=True
    )
    result = {
        'asset_id': args.asset_id, 'profile': args.profile, 'ok': True,
        'output': str(output), 'mesh_objects': len(meshes), 'armatures': len(armatures),
        'highpoly_faces': highpoly_faces, 'actions': sorted(actions),
        'warnings': warnings,
        'validation_note': 'Automated structural validation only; art direction, deformation, mocap rights and visual quality still require human review.'
    }
    Path(args.report).write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(json.dumps(result, ensure_ascii=False, indent=2))

if __name__ == '__main__':
    main()
