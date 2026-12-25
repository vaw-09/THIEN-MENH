# THIÊN MỆNH — AAA Production Roadmap

## Current release truth

V7 is a cross-platform web-game vertical slice and a security/data-integrity upgrade. It is **not yet an AAA game**. The playable scene still uses procedural or blockout-style art where production assets have not been supplied. This roadmap defines the actual production work; it does not label placeholder assets as complete.

## Hero characters

### Thiên Mệnh — male sword cultivator
- Independent high-poly sculpt and retopologized game mesh; recognizable face and silhouette.
- Layered inner robe, outer robe, shoulder/forearm armour, belt, ornaments, boots and weapon harness.
- Hair groom/cards with a PC high-quality setup and mobile-friendly LOD.
- Facial rig and blendshape set for blink, brows, jaw, phonemes, emotion and hit reactions.
- A distinct sword combat animation set: idle, locomotion, turn, jump/land, combo chain, heavy attacks, skills, dash, parry, hit reactions, knockdown, death and victory.

### Nguyệt Ly — female sword immortal
- Separate sculpt, face proportions, retopology and silhouette; not a recoloured duplicate of Thiên Mệnh.
- Layered inner dress, outer robe, long sleeves, waist ornaments, hair accessories, boots and weapon attachments.
- Dedicated hair and cloth secondary motion with mobile fallback.
- Independent facial blendshapes, rig controls and emotional poses.
- Separate graceful combat choreography, timing, transition poses and animation clips.

### Required exports
- Editable source files plus approved GLB/glTF runtime exports.
- Desktop hero textures: 4K Base Color, Normal, ORM and selected masks/emissive maps.
- Mobile texture fallback: 2K/1K sets, compressed and validated.
- At least two LODs, consistent scale/orientation, documented sockets and animation clip names.
- Facial expressions and corrective shapes reviewed in motion, not only in static screenshots.

## Creatures and boss

- Huyền Lang, Mộc Linh, Thiết Giáp Quy, U Minh Hồ and Phi Thiên Xà each need a unique silhouette, skeleton, materials, locomotion, attack, hit, death and spawn animation.
- Cửu U Ma Long needs a bespoke large-scale rig, wing/neck/tail deformation, boss telegraphs, multi-phase animation, arena interactions, sound/VFX cues and reward rules.
- Every enemy needs threat ranges, ability cooldowns, readable attack wind-ups, stagger rules, hit boxes and loot tables authored as data.

## Weapons, equipment and effects

- Unique production meshes for swords, heavy blades, talismans, armour, jewellery and rare relics.
- Rarity tiers must affect visual language and material treatment, not just UI colour.
- Server-authoritative inventory, reward roll, equip slot, item stats and loot claim.
- Combat effects need separate PC/mobile budgets and readability tests; critical attack warnings must remain visible on small screens.

## World and map

- Replace prototype terrain/trees/rocks with modular environment kits, authored landscape, landmarks and biome-specific lighting.
- Build four art-directed biomes: Cổ Linh Sơn, U Minh Cốc, Long Uyên and Linh Tuyền.
- Add spatial world map with coordinates, region unlocks, teleport network, quest markers, boss arenas and navigation data.
- Stream the world in cells with visibility, LOD, occlusion and mobile memory budgets.
- Quest and dialogue data need server-side progression, idempotent reward claims, migration/versioning and testable story flags.

## Runtime engineering

- Use GLB/glTF as the initial interchange format; add KTX2/Basis texture transcoding, mesh compression and proper runtime asset cache.
- Animation state machine with layered locomotion/combat, root-motion policy, weapon sockets and animation events.
- Device profiles: PC high/ultra, mobile high/medium/low; quality scaling for shadows, resolution, particles, post-processing and texture memory.
- Profile real Android devices, not only desktop browser emulation. Set targets only after representative hardware is selected.
- Add crash telemetry with privacy filtering, asset loading retries, offline detection and recoverable save transitions.

## Security and live-service engineering

- Keep account sessions, character ownership, inventory, equipment, quest state, rewards and economy server-authoritative.
- Move combat verification to server-simulated encounters. V7 still accepts a client-reported defeat event with cooldowns and quotas; it cannot prove a legitimate kill or validate aim, damage, movement and skill timing.
- Add MFA, verified email, password reset with single-use hashed tokens, session/device management and suspicious-login alerting.
- Use shared Redis-compatible rate-limit/session infrastructure if horizontally scaled.
- Use daily encrypted backups, offsite copies, restore drills, retention policy, least-privilege access and audited admin actions.
- Conduct independent penetration test, abuse tests, load test and privacy review before public release.

## Acceptance gates

1. Both heroes pass art review from front/side/back and facial close-up in neutral and combat lighting.
2. No major skinning defects, cloth/hair intersections, foot sliding or weapon drift through the full animation set.
3. Desktop and mobile texture/geometry budgets are documented and profiled on target devices.
4. Every enemy/boss attack has readable telegraph, correct hit validation and tested reward rules.
5. World map, teleport and quest markers correspond to actual traversable/streamed locations.
6. Game state and rewards survive reconnect and cannot be altered through client-supplied item stats or progression values.
7. Backup restore, data migration, authorization, session revocation and security regression tests pass.
8. Asset provenance, licenses, performer releases and editable source ownership are documented.
