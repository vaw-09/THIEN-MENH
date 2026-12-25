# THIÊN MỆNH — Production Character Art Handoff

## Status

The V6 runtime currently has procedural placeholder characters and a GLB loading hook. It does **not** contain professionally sculpted hero meshes, authored 2K/4K texture sets, production facial blendshapes, hair physics, mocap or animator-authored combat clips.

## Delivery structure

```text
public/assets/characters/
├── manifest.json
├── thien-menh/character.glb
└── nguyet-ly/character.glb
```

Use glTF 2.0 binary (.glb), with embedded or relative licensed assets. Units: meters; +Y up; face -Z; root at ground contact. Apply transforms and use consistent armature naming.

## Mesh and clothing

- Clean deformation topology around shoulders, elbows, wrists, hips, knees, neck, jaw and eyelids.
- Separate inner robe, outer robe, sleeves, belt/armor, ornaments, boots and weapon attachments when independent motion is needed.
- Provide weapon sockets `hand_r`, `hand_l`, `back_weapon` and VFX sockets `fx_root`, `fx_hand_r`, `fx_hand_l`, `fx_chest`.
- Supply a mobile geometry budget and at least one reduced LOD; avoid excessive transparent hair cards and overdraw.

## PBR map targets

| Map | Desktop hero | Mobile fallback |
|---|---:|---:|
| Base Color | 4096² | 2048² |
| Normal | 4096² | 2048² |
| ORM (AO/Roughness/Metallic) | 2048² | 1024² |
| Emissive | 1024–2048² | 1024² |
| Opacity/masks | 1024–2048² | 1024² |

Use consistent UVs and texel density. Base color must not contain baked lighting. Validate tangent-space normal convention. KTX2/Basis compression is recommended for deployment but still needs runtime integration and device tests.

## Facial shapes

At minimum provide normalized 0–1 morph targets named (case-insensitive matching):
- blink_l, blink_r, blink
- brow_up_l, brow_up_r, brow_frown
- jaw_open, mouth_smile, mouth_frown
- expression_angry, expression_surprised, expression_sad

Include neutral pose, corrective shapes, phoneme/jaw motion and expression tests. A production face controller/lip sync still needs implementation.

## Hair and cloth

Use hair bone chains or a vetted spring-bone implementation. Use authored secondary-motion bones or simplified physics for cloth. Mobile fallback may use baked animation/bone sway. Check clipping in idle, run, combat, dash and hit reactions.

## Animation clips

Supply named clips with documented root-motion/in-place convention:
- TM_Idle, TM_Walk, TM_Run, TM_Turn, TM_Jump, TM_Land
- TM_Sword_Combo_01, TM_Sword_Combo_02, TM_Sword_Heavy
- TM_Skill_Q, TM_Skill_R, TM_Ultimate_T, TM_Dash
- TM_Hit_Front, TM_Hit_Back, TM_Knockdown, TM_Death, TM_Victory
- TM_LockOn_Idle, TM_Meditate

Nguyệt Ly needs her own graceful combat timing and choreography, not only recolored Thiên Mệnh clips. Mocap must be cleaned/retargeted and supplied with performer/license rights.

## Validation

Check scale/orientation, missing textures, normals/material response, socket positions, all animation clips, foot sliding, weapon grip, cloth/hair collision, mobile/desktop LOD, triangle count, draw calls, texture memory and load times. Keep source .blend/authoring files and versioned runtime exports.
