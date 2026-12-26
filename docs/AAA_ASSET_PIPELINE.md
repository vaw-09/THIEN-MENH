# THIÊN MỆNH — 3D asset production pipeline

## Two different asset classes

The repository generator creates original stylized review/blockout geometry and procedural PBR maps. Those files are useful for validating scene scale, streaming, material channels, world composition and mobile budgets. They are NOT professional AAA hero/creature sculpts, final retopology, deform rigs, facial blendshapes or performer motion capture.

The production pipeline accepts artist-owned Blender source files and exports GLB only after structural checks. Art direction, silhouette, deformation, materials, facial quality, animation timing, cultural references and visual polish still require artist review.

## Source hand-off

For each hero, creature or boss, deliver:

- The native Blender source and a stable asset ID.
- TM_HIGH_POLY sculpt source, plus TM_LOD0, TM_LOD1, and preferably TM_LOD2 / TM_LOD3 game collections.
- A clean deform armature and validated weight painting; heroes also need facial shape keys, separate hair/cloth collections and named animation actions.
- UVs and physically based materials with base-color, normal and ORM (occlusion/roughness/metallic) maps.
- Collision proxy, scale/origin notes, texture dimensions, triangle budgets and a GLB export.
- Provenance, source license, creator attribution and performer consent/release records for any recorded or identifiable performance.

Do not submit private face scans, raw actor recordings or identifiable biometric data without explicit consent and a suitable production license.

## Validate and export with Blender

Run the validator with Blender's bundled Python:

    blender -b hero.blend --python scripts/blender/validate_and_export.py -- --asset-id hero_thien_menh --profile hero --output public/aaa-assets/models/hero_thien_menh.glb --report dist/reports/hero_thien_menh.json

Use profile creature or boss for non-player assets. A successful script run is a structural gate, not a visual sign-off. Review the exported GLB in Blender and the repository preview page before release.

## Build and verify

    python -m pip install -r requirements-3d.txt
    npm run assets:generate
    npm run assets:pack
    python scripts/verify_asset_pack.py

The pack format uses aligned byte offsets, explicit lengths, exclusive end offsets and SHA-256 hashes. A verifier pass proves file integrity and pack structure; it does not prove artistic quality.

## Runtime and mobile budgets

- Stream region chunks with bounded concurrent loads and release distant geometry/material/texture resources.
- Keep desktop source textures separate from mobile derivatives; Android bundles are built with a defined 512/1024/2048 texture profile.
- Provide multiple LODs and collision meshes for large scenes; use animation clips only when the GLB contains real rigged skeletons.
- Measure draw calls, triangles, texture memory, frame-time percentiles, thermal throttling and battery impact on representative Android hardware.
- Reject incomplete or unlicensed assets before packaging. Never label generated review proxies as final AAA content.

## Release acceptance

A production asset is accepted only after the automated report, license/provenance review, art review, animation/deformation review and real-device performance test are all attached to the release. CI can automate repeatable technical checks; it cannot invent professional art or consented mocap.
