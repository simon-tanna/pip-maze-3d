/**
 * The dev ground-truth overlay's slab (`G`): a thin `BLOOD` square over a whole tile, shown
 * while the hazard on it is lethal. Flames and spikes share the one geometry and material,
 * so the overlay adds a single program however many kinds it draws. Mummy contact
 * circles (`mummies.ts`) draw in the same material.
 */
import { BoxGeometry, Mesh, MeshStandardMaterial } from 'three';
import { TILE_SIZE, tileToWorld } from '@core/grid';
import type { GridPos } from '@core/grid';
import { color } from './palette';

const TRUTH_SLAB = new BoxGeometry(TILE_SIZE * 0.96, 0.04, TILE_SIZE * 0.96).translate(0, 0.02, 0);
/** The overlay's one material (the mummy contact circles share it too). */
export const TRUTH_MATERIAL = new MeshStandardMaterial({
  color: color('BLOOD'),
  emissive: color('BLOOD'),
});

/** A hidden truth slab on `tile`, named `name`. */
export function createTruthSlab(name: string, tile: GridPos = { col: 0, row: 0 }): Mesh {
  const m = new Mesh(TRUTH_SLAB, TRUTH_MATERIAL);
  const { x, z } = tileToWorld(tile.col, tile.row);
  m.position.set(x, 0, z);
  m.name = name;
  m.visible = false;
  return m;
}
