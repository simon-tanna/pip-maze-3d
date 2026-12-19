# 03: One skeleton per character instance

Spec: [Milestone 3, levels 5–10, the mummy pack and the run shell](../spec.md)

**What to build:** Rebind every skinned mesh of a character clone to one shared `Skeleton`, so seven mummies carry 7 bone textures, not 42. See the spec's _The mummy pack_ (shared skeleton).

- `instantiateCharacter` (`src/assets/models.ts`) rebinds each skinned mesh to the first mesh's `Skeleton`, keeping each mesh's own `bindMatrix`. Pip gets it too.
- `build_mummy.py` and the export contract are unchanged.
- Unit test (Node): one `Skeleton` per instance; shared `boneInverses` deep-equal each mesh's originals; `bindMatrix` unchanged; `boneMatrices` equal the unshared clone's in the bind pose and after a mixer step; two instances independent.

**Blocked by:** –

**Status:** resolved

- [x] One skeleton per instance, for the mummy and Pip
- [x] The unit test passes
- [x] `pnpm check` and `pnpm test:e2e` pass

## Comments

- 2026-12-19 (agent): done on `ticket/03-shared-skeleton`. `instantiateCharacter` (`src/assets/models.ts`) now assigns the first skinned mesh's `Skeleton` to every other skinned mesh of the clone (direct assignment, not `bind()`, so each mesh keeps its `bindMatrix` and `bindMatrixInverse` bit for bit). It throws, naming the model, if a mesh's bones or bone inverses differ from the first's, since sharing would then deform it wrongly. `instantiateCharacter` takes an optional `name` for that error; `loadCharacter` passes it. `tests/unit/shared-skeleton.test.ts` covers Pip and the mummy against an unshared `SkeletonUtils.clone`: one skeleton per instance, boneInverses/bindMatrix kept per mesh, equal `boneMatrices` in the bind pose and after a `walk` mixer step, and two independent instances. No existing test's expectations changed. `pnpm check`: 73 files, 718 passed, 2 skipped; e2e through the lock: 68 passed, 11 skipped. Separately, four docs on `feat/m3` failed `format:check` (`.scratch/m3-map/issues/05-shell-look.md`, `08-run-ending.md`, `docs/adr/0006-…`, `docs/perf/mummy-load-m3.md`), so they're Prettier-formatted in their own commit.
- 2026-12-19: Resolved. Merged into `feat/m3` (472d927). On `feat/m3`: `pnpm check` (718 unit tests) and e2e (68/68, 11 skipped) pass.
