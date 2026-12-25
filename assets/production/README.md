# Artist-owned production asset drop

Place approved, rights-cleared source projects under this folder in a dedicated asset-delivery branch. Do not commit raw performer scans, face captures or identifiable performance data without an explicit production license and consent record.

Expected hero hand-off:
- source sculpt project (.blend or native DCC project) with a TM_HIGH_POLY collection
- retopologized game meshes in TM_LOD0 and TM_LOD1 (TM_LOD2/TM_LOD3 recommended)
- one deform armature, facial blendshapes, TM_HAIR and TM_CLOTH collections
- named animation actions and retargeted TM_MOCAP_* clips where used
- GLB export, texture set, collision proxy and license/performer-release metadata
- signed review report and real-device performance measurements

The repository currently includes no professionally sculpted hero meshes and no real performer mocap recordings. The validator is a quality gate, not a substitute for artists, actors or animator review.
