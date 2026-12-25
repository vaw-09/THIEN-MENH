# THIÊN MỆNH — AAA production roadmap

## Quality target

The target is a high-fidelity third-person xianxia action RPG on PC and mobile. "AAA" is a production target, not a status claim for the current V6 vertical slice.

## Hero character production

Two distinct hero assets are required. Do not simply recolor one shared mesh.

### Thiên Mệnh — male sword cultivator
- Distinctive adult male face, sculpted planes, calibrated skin shading, eyelid/lip/cheek deformation.
- Layered inner robe, outer robe, shoulder/forearm armor, belt, tassels, boots and sword harness.
- Long dark hair with groom cards or strand-based authoring converted to a mobile-friendly runtime form.
- Sword-focused animation language: planted footwork, strong torso anticipation, broad weapon arcs and decisive recovery poses.

### Nguyệt Ly — female sword immortal
- Distinct adult female face and a separate facial proportion/shape design.
- Layered inner dress, outer flowing robe, waist ornaments, sleeves, hair accessories and weapon attachments.
- Long ponytail/ornamental hair with bone or spring secondary motion.
- Graceful, precise movement: floating transitions, narrow attack arcs, pivots, aerial follow-through and distinct idle performance.

### Character deliverables
- Approved concept sheets: front/side/back, facial close-ups, material callouts, color keys and weapon sheets.
- High-poly sculpt source, retopologized game mesh, clean UVs and LODs.
- Rigged skeleton with deformation tests, weapon sockets and VFX sockets.
- PBR maps: Base Color, Normal, ORM (AO/Roughness/Metallic), Emissive and masks as appropriate; 4K desktop hero set and 2K mobile set.
- Facial morph targets for blinks, brows, jaw, smile/frown, phonemes and emotion poses.
- Hair/cloth secondary motion with a reduced-cost mobile configuration.
- Animator-authored or licensed cleaned mocap clips for locomotion, combo chains, heavy attacks, skills, dash, hit reactions, knockdown, death, victory and meditation.
- Engine-ready GLB/glTF export and approved editable source files.

## World and combat production
1. Replace prototype ground/trees/rocks with modular environment kits, authored terrain, landmarks and biome-specific lighting.
2. Build a real spatial world map with coordinates, streaming cells, navigation and world-state.
3. Give every creature a readable silhouette, skeleton, authored locomotion/attack/hit/death clips and VFX.
4. Create boss encounters with telegraphs, phases, arena mechanics, reward tables and repeatable QA.
5. Move inventory, quest state, loot grants and progression to server-authoritative APIs.
6. Add save versioning, migration, idempotent loot transactions, anti-cheat validation and audit logs.
7. Profile draw calls, shader cost, texture memory, GPU memory, CPU frame time, network latency and battery consumption.

## Acceptance gates
- Visual review of both heroes in neutral light and combat lighting; no placeholder meshes.
- No broken deformation or penetrations through all required clips.
- Face tests: blink, speech/jaw, anger, fear, sadness, smile and hit reaction.
- Desktop textures at target 4K; mobile fallback at target 2K with memory budgets validated.
- All clips retargeted and cleaned; no foot sliding, weapon drift or severe cloth/hair intersections.
- Mobile low/mid-tier and desktop reference-device performance test reports attached.
- Gameplay saves and drops validated server-side, with recovery and exploit tests.
- Asset licenses, performer releases and source provenance documented.

## Current status

V6 is a prototype/vertical slice. It does not include the production deliverables above. They must be created by character artists, technical artists, riggers, environment artists, VFX artists, sound designers, animators and QA, or supplied as properly licensed assets.
