import { expect, test } from 'bun:test';
import { GROW_MS } from '../../src/shared/content';
import {
  cellAt,
  cellCenter,
  editableCell,
  emptyGround,
  expandLegacyBeds,
  FRUIT_GROW_MS,
  fruitReady,
  groundKind,
  groundSchema,
  hitObject,
  landAction,
  objectAt,
  TREE_GROW_MS,
  tendGround,
} from '../../src/shared/gardening';

const now = 1_000_000;
const patch = { x: 528, y: 486 };
const index = cellAt(patch);

test('turns ordinary grass into beds, crops, or a path; rejects duplicate and out-of-range work', () => {
  const state = emptyGround();
  expect(cellCenter(index)).toEqual(patch);
  expect(landAction(state, 'hoe', index, now)?.op).toBe('till');
  expect(tendGround(state, { x: 0, y: 500 }, 'till', index, now)).toBeNull();
  expect(tendGround(state, patch, 'sow', index, now)).toBeNull();
  expect(tendGround(state, patch, 'till', index, now)).toBeTruthy();
  expect(tendGround(state, patch, 'till', index, now)).toBeNull();
  expect(tendGround(state, patch, 'sow', index, now)).toBeTruthy();
  expect(tendGround(state, patch, 'reap', index, now + GROW_MS - 1)).toBeNull();
  expect(tendGround(state, patch, 'reap', index, now + GROW_MS)).toBeTruthy();
  expect(groundKind(state, index, now + GROW_MS)).toBe('soil');
  expect(tendGround(state, patch, 'level', index, now)).toBeTruthy();
  expect(tendGround(state, patch, 'lay', index, now)).toBeTruthy();
  expect(tendGround(state, patch, 'lay', index, now)).toBeNull();
  expect(tendGround(state, patch, 'lift', index, now)).toBeTruthy();
  expect(groundKind(state, index, now)).toBe('grass');
});

test('weeds stay pulled through other edits and cannot be recreated by lifting a path', () => {
  const pos = { x: 440, y: 522 };
  const cell = cellAt(pos);
  const state = emptyGround();
  expect(groundKind(state, cell, now)).toBe('weed');
  expect(tendGround(state, pos, 'lay', cell, now)).toBeNull();
  for (const op of ['weed', 'lay', 'lift']) expect(tendGround(state, pos, op, cell, now)).toBeTruthy();
  expect(groundKind(groundSchema.parse(JSON.parse(JSON.stringify(state))), cell, now)).toBe('grass');
});

test('protects river, bridge, houses and scenery, but makes the old garden editable', () => {
  for (const p of [
    { x: 970, y: 250 },
    { x: 930, y: 511 },
    { x: 441, y: 362 },
    { x: 373, y: 571 },
    { x: -1400, y: 500 },
  ]) {
    expect(editableCell(cellAt(p))).toBe(false);
    expect(tendGround(emptyGround(), p, 'till', cellAt(p), now)).toBeNull();
  }
});

test('wild fruit regrows; trees can be pulled and replanted on a free tile', () => {
  const state = emptyGround();
  const index = cellAt({ x: 484, y: 90 });
  const near = { x: 484, y: 124 };
  expect(hitObject(state, { x: 484, y: 39 }, now)).toBe(index);
  expect(tendGround(state, near, 'fruit', index, now)).toBe('사과를 땄어.');
  expect(tendGround(state, near, 'fruit', index, now)).toBeNull();
  expect(fruitReady(state, index, now + FRUIT_GROW_MS - 1)).toBe(false);
  expect(fruitReady(state, index, now + FRUIT_GROW_MS)).toBe(true);
  expect(tendGround(state, near, 'pull-tree', index, now)).toBeTruthy();
  expect(objectAt(state, index)).toBeNull();
  expect(groundSchema.safeParse(JSON.parse(JSON.stringify(state))).success).toBe(true);

  const tree = cellAt({ x: 528, y: 486 });
  expect(tendGround(state, { x: 528, y: 521 }, 'plant-tree', tree, now)).toBeTruthy();
  expect(fruitReady(state, tree, now + TREE_GROW_MS - 1)).toBe(false);
  expect(fruitReady(state, tree, now + TREE_GROW_MS)).toBe(true);
});

test('benches and mats occupy real cells and the original crop timers migrate', () => {
  const state = expandLegacyBeds([now]);
  expect(Object.values(state.cells)).toEqual([now]);
  expect(editableCell(cellAt({ x: 490, y: 678 }))).toBe(true);
  const near = { x: 528, y: 521 };
  expect(tendGround(state, patch, 'place-bench', index, now)).toBeNull();
  expect(tendGround(state, near, 'place-bench', index, now)).toBeTruthy();
  expect(tendGround(state, near, 'place-mat', index, now)).toBeNull();
  expect(objectAt(state, index)?.kind).toBe('bench');
  expect(tendGround(state, near, 'lift-bench', index, now)).toBeTruthy();
  expect(tendGround(state, near, 'place-mat', index, now)).toBeTruthy();
  expect(objectAt(state, index)?.kind).toBe('mat');
});
