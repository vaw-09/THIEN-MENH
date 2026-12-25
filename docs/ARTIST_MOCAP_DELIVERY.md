# THIÊN MỆNH — High-poly, rig and motion-capture delivery standard

## Deliverables per hero

1. Original high-poly sculpt source, with approved front/side/back/three-quarter review.
2. Retopologized deformation mesh and LOD0–LOD3, UVs, bake cage and documented scale.
3. 4K source PBR maps (base color, tangent normal, packed AO/roughness/metallic, plus justified emissive/masks); mobile 1K/2K variants.
4. Deform skeleton, facial bones and blendshapes, corrective shapes, hair attachment chains and cloth secondary-motion bones.
5. Named animation clips, root-motion convention, weapon sockets, collision proxies and GLB export.
6. Source-project file, texture source files, provenance, license and review report.

## Facial shape-key minimum

Use consistent, neutral-pose, 0–1 values and document left/right conventions:
- blink_l, blink_r, blink
- brow_up_l, brow_up_r, brow_frown
- jaw_open, mouth_smile, mouth_frown
- expression_angry, expression_surprised, expression_sad
- phoneme shapes needed by the selected dialogue/lip-sync system
- corrective shapes for extreme jaw, eyelid and cheek poses

## Hair and cloth

Prefer groomed hair cards or authored strands that bake cleanly to game LODs. Attach long hair to a small spring-bone chain. Cloth uses layered meshes plus authored secondary-motion bones or a vetted simulation. Supply a mobile fallback; do not rely on full-resolution per-strand or cloth physics on phones.

## Real performer capture

Capture must be performed by a consenting actor under a written performer release. Keep the signed release, compensation/usage terms, project name, capture date, take identifier, performer pseudonym, equipment/calibration metadata, frame rate, skeleton definition, root-motion convention and retarget target with the source take. Obtain separate permission for face likeness, voice and promotional use; gameplay-animation permission does not automatically grant those rights.

Recommended source package:
- raw takes in BVH or FBX plus a neutral calibration/T-pose take
- reference video and take log, stored with restricted access
- cleaned, foot-locked and retargeted FBX/GLB actions named TM_MOCAP_*
- animator-authored supernatural key poses and impact corrections
- contact review for foot sliding, hand-to-weapon grip, root motion, collisions and recovery

Mocap is not automatically suitable for stylized sword combat. Clean and augment it with animator-authored anticipation, follow-through, hit-stop, aerial control and VFX timing. Never label keyframed/procedural animation as real performer mocap.

## Automated gate

Run Blender in background mode:
```bash
blender -b hero.blend --python scripts/blender/validate_and_export.py -- --asset-id thien_menh --profile hero --output public/assets/characters/thien-menh/character.glb --report dist/thien-menh-art-report.json
```

The validator checks required collections, a deform armature, minimum bone families, facial shape-key families, animation names and an exportable GLB. It cannot determine whether a sculpt looks good, whether an actor consented, or whether mocap has been cleaned. Those require a human review and attached evidence.

## Current truthful status

No real actor recordings, performer releases, high-poly artist source projects, complete facial rigs or polished hero animation libraries are bundled in this repository. The existing generated GLBs remain procedural greybox/review assets until accepted artist drops pass this pipeline and human review.
