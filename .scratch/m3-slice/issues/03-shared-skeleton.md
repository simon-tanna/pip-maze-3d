# 03: One skeleton per character instance

Spec: [Milestone 3, levels 5–10, the mummy pack and the run shell](../spec.md)

**What to build:** Rebind every skinned mesh of a character clone to one shared `Skeleton`, so seven mummies carry 7 bone textures, not 42. See the spec's _The mummy pack_ (shared skeleton).

- `instantiateCharacter` (`src/assets/models.ts`) rebinds each skinned mesh to the first mesh's `Skeleton`, keeping each mesh's own `bindMatrix`. Pip gets it too.
- `build_mummy.py` and the export contract are unchanged.
- Unit test (Node): one `Skeleton` per instance; shared `boneInverses` deep-equal each mesh's originals; `bindMatrix` unchanged; `boneMatrices` equal the unshared clone's in the bind pose and after a mixer step; two instances independent.

**Blocked by:** –

**Status:** ready-for-agent

- [ ] One skeleton per instance, for the mummy and Pip
- [ ] The unit test passes
- [ ] `pnpm check` and `pnpm test:e2e` pass

## Comments
