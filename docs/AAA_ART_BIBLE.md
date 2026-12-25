# THIÊN MỆNH — AAA Visual Development Bible
Version: V1 production brief
Status: art direction and acceptance criteria; this file is not a claim that finished 3D assets exist.

## Visual identity
- Genre: Vietnamese-inspired xianxia open-world action RPG.
- Mood: sacred mountain grandeur, weathered jade, ancient bronze, moonlit silk and black-gold demonic corruption.
- Palette: deep ink blue #071522, jade #174C4B, cloud silver #C7D7D7, warm gold #C8A45C, moonlight #B9D8E8 and abyss crimson #8B2437.
- Shape language: heroes use long vertical lines and flowing cloth; beasts use readable weight and silhouette; demons use broken symmetry, layered horns and corrupted organic forms.
- Avoid generic marketplace assets as final hero/boss assets. Kitbash is allowed for blockout and distant background dressing.

## Hero sheets

### Thiên Mệnh — male sword cultivator
- Young adult male immortal swordsman, disciplined and restrained; an original identity, not a copy of another franchise.
- Tall athletic silhouette, narrow waist, long layered robe panels, shoulder guards and a visible scabbard.
- Sharp oval face, focused eyes and a distinctive brow/scar detail; blendshapes for neutral, anger, pain, exertion, smile and blink.
- Long black hair tied half-up with a jade/gold clasp; groomed strands or hair cards with secondary motion.
- Midnight-blue inner robe, teal/jade outer layers, muted bronze embroidery and segmented light armor.
- Weapon: Thiên Mệnh Kiếm — straight jian, dark steel spine, pale jade fuller, restrained gold inscriptions and a small tassel.
- Animations: breathing/idle, walk/run/sprint, start/stop, jump/land, 3-hit light combo, charged heavy, sword-qi wave, parry, perfect dodge, stagger, knockdown, finisher, sheath/unsheathe, victory and death.

### Nguyệt Ly — female sword immortal
- Elegant but athletic sword immortal with a face, silhouette and combat identity distinct from Thiên Mệnh.
- Graceful silhouette, layered sleeves, asymmetric mantle and split skirt panels over fitted combat underlayers to avoid clipping.
- Soft oval face with distinct eye/cheek proportions; neutral, focus, anger, strain, pain, smile, blink and phoneme shapes.
- Silver-black or blue-black long hair with crescent ornament; two secondary-motion groups plus ribbon simulation.
- Moon-silver, cold jade and muted violet palette; silk, satin, lacquered armor inserts and restrained translucent cloth.
- Weapon: Nguyệt Ảnh Kiếm — slender jian with moonstone guard, silver-blue fuller and crescent pommel.
- Animations: graceful 3-hit combo, orbiting cut, moonlight arc, aerial follow-up, parry, perfect dodge, hit reactions, recovery and finisher.

## Enemy sculpt briefs

| Creature | Silhouette and anatomy | Material identity | Animation set |
|---|---|---|---|
| Huyền Lang | Lean supernatural wolf, low stalking head, long shoulder line, oversized foreclaws | Charcoal fur, cold cyan eyes, frost breath | Idle, sniff, stalk, run, leap bite, claw combo, stagger, death |
| Lang Vương | Alpha wolf with broad chest, crown/horn silhouette and battle scars | Obsidian fur, ember-red cracks, jade-black mane | Roar, command howl, pounce, double swipe, phase transition, death |
| Mộc Linh | Root-and-bark spirit, branch antlers, hollow torso and seed core | Wet bark, moss, amber sap emissive | Root emergence, walk, vine lash, root trap, stagger, collapse |
| Thiết Giáp Quy | Heavy turtle guardian, low center of gravity, layered shell plates | Weathered bronze, stone, moss and dust | Brace, shell roll, ground slam, short charge, shell break, death |
| U Minh Hồ | Agile multi-tail fox, narrow torso and long tail silhouette | Smoke-black fur, violet/blue ghost fire, reflective eyes | Blink, feint, tail sweep, illusion, teleport, dissolve |
| Phi Thiên Xà | Flying serpent, horned head, fin-like wings, readable S-curve | Pale jade scales, dark dorsal plates, luminous throat | Coil, glide, dive, venom spit, aerial turn, crash |

## Boss: Cửu U Ma Long
- Colossal eastern dragon with elongated serpentine body, antler-like horns, whiskers, four clawed limbs and torn cloud-fins; keep the design original.
- Obsidian scales, ancient bronze plates, cracked crimson-black energy veins, pale bone horns and restrained gold runes.
- Arena: Long Uyên crater with broken pillars, drowned stone terraces, wind-blown ash and an abyssal gate.
- Phase 1 (100–60%): ground sweep, claw slam and clearly telegraphed breath cone.
- Phase 2 (60–20%): wing-assisted lift, dive strike, tail sweep and two-stage breath pattern.
- Phase 3 (20–0%): short aerial sequences and collapsing energy pillars; faster cadence but readable safe zones.
- Deliver: hero sculpt, game mesh, 3–4 LODs, full rig, jaw/facial rig, body/whisker secondary motion, bespoke attack montage, hit reactions, death, VFX and audio events.

## World map key
1. Thanh Vân Sơn Môn — starting hub, sect gate, terraced cliffs, waterfalls, prayer flags and safe NPC area.
2. Vân Hải Sơn — cloud forests, suspended bridges, bamboo groves, training courtyards and Huyền Lang/Mộc Linh habitats.
3. U Minh Cốc — sunken ravine, spectral lanterns, violet mist and broken shrines; U Minh Hồ and Phi Thiên Xà territory.
4. Huyền Thiết Sơn Mạch — mining roads, bronze foundries, ruined watchtowers and Thiết Giáp Quy territory.
5. Long Uyên — endgame crater, black-glass terrain, broken imperial pillars and Cửu U Ma Long arena.
6. Thượng Cổ Phế Thành — late-game vertical ruins, puzzle courtyards, dungeons and rare crafting materials.

Macro-map rules:
- Put the mountain spine north/south, river basin through the central sect valley, western forest, eastern ravine, southern industrial ridge and northern abyss crater.
- Every region needs one distant landmark, traversal shortcut, hub/respawn, enemy level band, dungeon entrance and server-authored quest/loot boundary.
- Approve a 2D world map and greybox before sculpting every rock/tree.

## Sculpt, retopology, rig and mocap pipeline
1. Approve blockout silhouettes in front, side, back and 3/4 views.
2. High-poly sculpt in ZBrush/Blender: anatomy, cloth folds, armor bevels, scars, scales/fur breakup and weapon engraving.
3. Retopologize into deformation-friendly quads; maintain clean shoulder, elbow, hip, knee, jaw and finger loops.
4. UV with consistent texel density; bake high-to-low normal, AO, curvature and thickness.
5. Build humanoid skeleton, facial bones/blendshapes, corrective shapes, cloth bones and hair cards/strands.
6. Capture mocap references, retarget to project skeleton, clean foot sliding, hand-to-weapon contact, root motion and timing; animator-authored key poses for supernatural attacks.
7. Export GLB/glTF with PBR materials, named animation clips, skeleton and LODs; validate in the real browser renderer.

## PBR texture targets
- Hero PC close-up: 4K Base Color, Normal and packed ORM (occlusion/roughness/metallic); add emissive only where justified.
- Mobile/web: 1K–2K per material set with device tiers and mipmaps; never force all 4K maps onto phones.
- Boss: 4K primary body/head, 2K secondary parts/armor; lower-resolution LOD materials at distance.
- Optional maps: emissive, clearcoat, transmission and opacity, only when the renderer supports them and overdraw is budgeted.
- Author in Substance Painter/Designer; model/rig in Blender/Maya; sculpt in ZBrush or Blender. Use original or correctly licensed assets.
- Deliver KTX2/Basis Universal for GPU-friendly web distribution. Choose ETC1S or UASTC by content and validate normal/ORM quality on target GPUs.

## Browser and mobile rendering gates
- WebGL2 baseline; feature-detected WebGPU experiments only after broad device tests.
- GLB/glTF, KTX2, Draco/Meshopt, instancing, frustum/occlusion culling, shadow tiers, impostors and streamed world chunks.
- PC tier: richer shadows, foliage density, material resolution, AO and post-processing.
- Mobile tier: selectable 30/60 FPS, dynamic resolution, reduced shadow cascades, simplified hair/cloth, smaller texture bundles and thermal-aware quality reduction.
- 4K source textures are not the same as 4K runtime textures. Measure GPU memory, download size, frame time, load time and thermal stability on real devices.
- Definition of done: visual review plus measured frame budget, draw calls, memory, load time and animation-clipping checks on PC and at least two mobile tiers.
