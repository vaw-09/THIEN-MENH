# THIEN-MENH asset provenance and production readiness

## Original procedural asset pack

The generator creates 14 original stylized character/weapon/creature/landmark GLB proxies, six adjacent 32×32 metre terrain-region tiles (Thanh Vân, Vân Hải, U Minh, Huyền Thiết, Long Uyên and Thượng Cổ), and two 4096×4096 procedural PBR texture sets. The terrain tiles share a global height function and neighbor metadata for a continuous world greybox. These remain preview/blockout assets, not hand-sculpted AAA content or an implemented runtime streaming system.

The binary archive uses:
- 8-byte TMASSET1 magic and two little-endian uint32 header fields (version and entry count).
- 4096-byte alignment by default.
- A unique asset_id, absolute byte offset, length, exclusive end offset, alignment, format and SHA-256 for every item.
- A pack-level SHA-256 in a separate manifest.
- A verifier that detects overlaps, malformed ranges, wrong offsets and modified asset bytes.

The offsets refer to byte positions in the TPAK archive. They are not process-memory offsets, runtime pointers or cheat offsets.

## World blockout and next production work

The six terrain tiles export as separate GLB chunks with grid, origin, size and neighbor metadata in `catalog.json`. They establish the first world layout and match terrain-edge height samples. They do not include final biome blending, foliage density, paths/navmesh, collision, NPCs, quests, dungeons, weather/audio or runtime world streaming.

## Third-party sources and licenses

These are acquisition candidates, not assets claimed as already downloaded or bundled.

| Need | Official source | What is available | License |
|---|---|---|---|
| Humanoid rigged base mesh | https://quaternius.com/packs/universalbasecharacters.html | Six male/female base models; animation-friendly topology and humanoid rig; glTF/FBX; page describes average 13k triangles | CC0 |
| Combat / locomotion animation | https://quaternius.com/packs/universalanimationlibrary2.html | 130+ retargetable animation clips, including melee combos, root-motion and in-place variants | CC0; animation library, not evidence of raw performer mocap |
| Fantasy outfit parts | https://quaternius.com/packs/modularcharacteroutfitsfantasy.html | 12 modular outfits / 62 parts | CC0 |
| Fantasy humanoid species | https://quaternius.com/packs/charactersfantasyraces.html | 12 low-poly humanoid player models, five races, male/female variants, texture variations and size/muscularity morph target | CC0; retain the exact kit license file |
| 4K PBR fabric | https://ambientcg.com/view?id=Fabric004 | Fabric 004 offers 4K PNG PBR maps | CC0 |
| 4K PBR material | https://ambientcg.com/view?id=Tiles140 | Tiles 140 download options include 4K PBR maps | CC0 |
| Models, textures, HDRIs | https://polyhaven.com/license | Poly Haven states its models, textures and HDRIs are CC0 and can be used commercially | CC0 |

Preserve the exact downloaded archive, its license text, creator, source URL, download date and SHA-256 before import. Do not scrape preview images, and do not bundle an asset with an unclear license.

## Actual AAA gates still required

1. Replace the hero proxies with approved high-poly sculpting and deformation-ready retopology.
2. Create original high-poly beast and dragon sculpts and bake normal, AO, curvature and other maps.
3. Build body/face/hand/cloth/hair rigs and capture properly licensed performer mocap or acquire licensed animation, then retarget and clean foot/weapon contact.
4. Create combat state machines, hit windows, root-motion rules, boss telegraphs and hit reactions.
5. Author streamed world regions with final terrain, foliage, lighting, weather, audio, collision, dungeons and quests.
6. Validate PC and multiple mobile tiers using real-device performance, memory, heat, frame-time and loading captures.

A generated pack is not evidence that these gates are complete.
