# THIÊN MỆNH — AAA Production Roadmap

This is a production target and acceptance plan, not a claim that the listed art or gameplay is already complete.

## Character production
- Thiên Mệnh: original male sword cultivator, hero-quality sculpt, retopology, deformation-ready topology, facial blendshapes, groomed hair cards/strands, layered cloth/armor, PBR material set and bespoke combat animation.
- Nguyệt Ly: original female sword immortal with a distinct face/silhouette, facial expression set, layered silk/armor, hair dynamics and a separate combat style.
- Deliverables per hero: source sculpt, game mesh, LOD0-3, UVs, 2K/4K base color/normal/roughness/metallic/AO maps, skeleton, facial rig, cloth/hair setup, locomotion/combat animation clips, GLB/GLTF export and mobile fallback.
- Quality gates: clean deformation, no visible clipping in approved animation set, consistent texel density, PBR validation, draw-call and memory budgets per target device.

## Combat
- Server-authoritative combat rules for online rewards and PvP: movement validation, hit validation, skill cooldowns, stamina/mana, invulnerability windows, stagger, parry, dodge and damage calculation.
- Client prediction/interpolation for responsive controls; server reconciliation and replayable combat logs.
- Enemy behavior trees/state machines, telegraphed attacks, stagger/phase transitions and boss encounter scripting.
- Distinct skill kits for Thiên Mệnh (sword pressure, sword qi, sword formation) and Nguyệt Ly (graceful multi-hit, frost/moonlight control, aerial finisher).

## World and content
- Region streaming, terrain/material layers, foliage and rock sets, caves, sect hubs, dungeons, world events, NPC schedules and quest state.
- Quest graph with prerequisites, branching outcomes, dialogue localization and server-validated rewards.
- Loot tables versioned on server, item affixes and rarity, crafting/refining, equipment slots and economy sinks.
- Boss roster includes Cửu U Ma Long with multi-phase encounter and bespoke animation/VFX.

## Rendering and platforms
- Three.js WebGL2 baseline with optional WebGPU experiments only after feature detection; GLTF/Draco/KTX2 pipelines, PBR, environment probes, cascaded/shadow quality tiers, instancing, occlusion and distance-based LOD.
- Mobile tiers: low-memory asset bundles, capped resolution, dynamic resolution, thermal-aware frame budget, simplified hair/cloth and touch-first combat HUD.
- PC tiers: high-resolution textures, higher shadow quality, scalable post-processing, gamepad and remappable keyboard/mouse input.
- APK and website must use the same gameplay/content APIs and server authority.

## Current state and honest milestone criteria
The existing V7 repository embeds the V7 HTML game payload and has a Node/SQLite account/game API with Argon2id, revocable server-side sessions, CSRF/Origin checks, ownership checks, server-issued loot records and encrypted backup scripts. The current client/game is a vertical slice, not an AAA open-world release. V7 still lacks fully authoritative real-time combat simulation, production sculpted hero/enemy/boss assets, mocap/animator-authored animation library, full 2K/4K PBR sets, facial blendshape rigs, production world streaming and load-tested MMO infrastructure.

A milestone is only marked complete when its asset/source files exist, automated tests pass, target-device performance is measured and a reproducible build is attached to the release.


## Art direction source of truth
See [AAA_ART_BIBLE.md](./AAA_ART_BIBLE.md) for approved silhouettes, materials, character/creature/boss sheets, macro-map design, PBR targets and sculpt-to-game-mesh pipeline.

## Combat implementation boundary
See [COMBAT_SERVER_AUTHORITATIVE.md](./COMBAT_SERVER_AUTHORITATIVE.md). The repository now has an authoritative HTTP encounter/action layer; this is not yet a full dedicated real-time MMO simulation or client-integrated multiplayer launch. PvP, world tick workers, multi-instance state, rollback/reconciliation and load testing remain production milestones.

## V11 implementation note — prototype components added

- simulation-server.js + src/simulation-core.js: independent WebSocket process, existing session/character ownership check, 20 Hz server movement tick, sequence validation, idle timeout and area-of-interest snapshots. It is single-process/in-memory movement only; no persisted positions, distributed workers, collision solver, PvP or authoritative WS combat.
- public/world/manifest.json + public/runtime/world-stream.js: six adjacent 32 m regions and a GLTF loading/unloading manager. The V7 renderer still needs to supply its live scene, GLTFLoader and player coordinates to the manager.
- public/runtime/quality.js: hardware-tier selection and adaptive frame-budget profile events. The renderer must subscribe and apply shadow/texture/post-processing tiers.
- Android workflow: mobile bundle removes the source 4K texture payload and creates 1K WebP/PNG mobile maps, then compiles/verifies a debug APK. Set TM_ANDROID_SERVER_URL as an HTTPS repository Actions variable to target a live backend.
- Sculpt/mocap: the artist handoff and Blender validator exist; no performer footage, real mocap, professionally sculpted source, final face/hair/cloth rig or animation set has been generated. Those require a licensed artist/actor handoff and review.

## V12 renderer wiring

The V7 3D module is patched only after its embedded source passes byte-count and SHA-256 verification. Its bridge exposes bounded movement intent, local player transforms, GLTFLoader, combat state events and a world-stream scene adapter. The local-to-server coordinate offset is (+16,+16); server-issued region teleport destinations are allowlisted and cooldown-limited. The 20 Hz server owns movement position; the browser predicts motion and reconciles snapshots.

The current procedural GLB pack has richer geometry detail after this update and the chunk generator emits chunk-local terrain/props. It remains blockout art with no production skinning, corrective facial blendshapes or performer mocap. Those remain artist/actor deliverables and are explicitly left unchecked in Gate C.
