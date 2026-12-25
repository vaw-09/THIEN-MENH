# THIÊN MỆNH — Production Character Art Handoff

## Status (important)

This repository currently contains **procedural placeholder characters** and a GLB loading hook. It does **not** contain professional sculpted Thiên Mệnh / Nguyệt Ly meshes, 2K/4K authored texture sets, facial blendshape data, hair simulation, mocap, or animator-authored combat clips. Those items require a real DCC/character-art pipeline and source assets. Do not represent the V7 placeholders as finished AAA characters.

## Delivery structure

```text
public/assets/characters/
├── manifest.json
├── thien-menh/
│   └── character.glb
└── nguyet-ly/
    └── character.glb
```

The current runtime checks these two `character.glb` paths. It replaces the procedural visual when the corresponding file is present. A production pass should extend this to separately streamed PC/mobile LOD packages and animation bundles; that streaming is not yet implemented.

## Mesh and scene requirements

- Deliver glTF 2.0 binary (`.glb`) with embedded or relative, rights-cleared resources.
- Scene units: meters; +Y up; character faces -Z; root origin at the ground contact point between the feet.
- Apply transforms; no negative object scales; use a consistent armature origin and naming scheme for both heroes.
- Keep deformation topology clean around shoulders, elbows, wrists, hips, knees, neck, jaw and eyelids.
- Separate skinned clothing layers that need independent simulation or visibility (inner robe, outer robe, sleeves, belt/armor, ornaments, boots, weapon attachments).
- Provide mobile-appropriate geometry budgets and avoid unnecessary transparent hair cards or overlapping cloth layers.
- Weapon sockets: `hand_r`, `hand_l`, `back_weapon`; VFX sockets: `fx_root`, `fx_hand_r`, `fx_hand_l`, `fx_chest`.

## PBR texture set

Author physically-based maps with consistent UVs and texel density. Recommended hero delivery:

| Map | Desktop hero | Mobile fallback | Notes |
|---|---:|---:|---|
| Base Color | 4096² | 2048² | sRGB, no baked lighting |
| Normal | 4096² | 2048² | tangent-space, OpenGL +Y convention unless documented |
| ORM | 2048² | 1024² | R=AO, G=roughness, B=metallic |
| Emissive | 1024²–2048² | 1024² | only for jade, runes and magical accents |
| Opacity / mask | 1024²–2048² | 1024² | only where required |

Use compact GPU texture delivery (KTX2/Basis Universal) for production deployment after validating the target mobile devices. The single-file GLB currently uses whatever material textures are embedded or referenced by that GLB; KTX2 transcoder setup is a separate integration item.

## Facial rig and blendshape names

Create a facial rig that supports phoneme/jaw motion and expressive performance. At minimum supply normalized 0–1 morph targets with these semantic names (case-insensitive substring matching is used by the small V7 hook for expressions):

- `blink_l`, `blink_r`, `blink`
- `brow_up_l`, `brow_up_r`, `brow_frown`
- `jaw_open`, `mouth_smile`, `mouth_frown`
- `expression_angry`, `expression_surprised`, `expression_sad`

Include neutral facial pose and corrective shapes for extreme jaw/eye poses. The V7 helper `setFaceExpression(name, weight)` can drive matching morph target names once the model is present; a complete expression controller, lip-sync and emotion state machine still need integration.

## Hair and cloth motion

- Hair should use a small bone chain or a vetted spring-bone implementation; avoid high-cost per-strand physics on mobile.
- Supply hair attachment bones and consistent bind poses.
- Cloth should use authored secondary-motion bones or a simplified physics pass, with mobile fallback to baked animation / bone sway.
- Keep facial strands and long hair from intersecting the face/eyes in idle, run, combat and dash poses.

## Animation hand-off

Deliver named clips with consistent in-place/root-motion conventions and a neutral retarget pose:

- `TM_Idle`, `TM_Walk`, `TM_Run`, `TM_Turn`, `TM_Jump`, `TM_Land`
- `TM_Sword_Combo_01`, `TM_Sword_Combo_02`, `TM_Sword_Heavy`
- `TM_Skill_Q`, `TM_Skill_R`, `TM_Ultimate_T`, `TM_Dash`
- `TM_Hit_Front`, `TM_Hit_Back`, `TM_Knockdown`, `TM_Death`, `TM_Victory`
- `TM_LockOn_Idle`, `TM_Meditate`

For Nguyệt Ly, provide a distinct graceful combat set and timing, not only recolored Thiên Mệnh clips. Animation should be authored/cleaned by an animator or motion-capture cleanup artist. Mocap source takes are not runtime deliverables; supply cleaned, retargeted clips and confirm all performer/licensing rights.

## Validation checklist

- Both heroes load at the correct scale and face -Z.
- No missing textures, broken normals, black materials, or external file paths that fail on the server.
- Test idle / walk / run / all attacks / dash / hit / death at mobile and desktop quality settings.
- Check hand sockets, weapon grip, foot sliding, cloth clipping, hair collision and facial expressions.
- Confirm triangle count, draw calls, texture memory, shader compile time and load time on representative low/mid/high mobile devices.
- Keep an approved source file (e.g. `.blend`) and versioned exports outside the runtime folder.

## V11 artist delivery validator

See ARTIST_MOCAP_DELIVERY.md. The Blender validator at scripts/blender/validate_and_export.py checks required scene collections, armature/bone families, facial shape-key families, hair/cloth group presence, animation action names and GLB export. It cannot judge anatomy, deformation quality, facial performance, motion polish, actor consent or source licensing; human art and production review remain mandatory.
