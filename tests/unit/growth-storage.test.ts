import { Database } from 'bun:sqlite';
import { expect, test } from 'bun:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createProfile, emptySpace, selfState, settleHome } from '../../src/server/rules';
import { type VillageSql, VillageStore } from '../../src/server/storage';
import { award } from '../../src/shared/growth';
import { INCOME_MINUTE_MS, retainedCareer } from '../../src/shared/income';

const openStore = (file: string) => {
  const db = new Database(file);
  const storage: VillageSql = {
    exec<Row extends Record<string, ArrayBuffer | string | number | null>>(
      query: string,
      ...values: (ArrayBuffer | number | string | null)[]
    ) {
      const rows = db
        .query(query)
        .all(...values.map((value) => (value instanceof ArrayBuffer ? new Uint8Array(value) : value)));
      return { toArray: () => rows as Row[] };
    },
  };
  return { db, store: new VillageStore(storage) };
};

test('historical career survives SQLite hydration, growth, one-coin pay, and restart without creating new career data', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'deckoland-grow-save-'));
  const file = join(folder, 'village.sqlite');
  let opened = openStore(file);
  try {
    const original = createProfile('legacy-hash', 0, '기존 덱코');
    const fresh = createProfile('new-hash', 1, '새 덱코');
    const { xp, affection: _affection, hunger: _hunger, growthAt: _growthAt, walkAt: _walkAt, ...legacy } = original;
    const payload = {
      ...emptySpace(),
      map: { version: 1, seed: 'e9553817880e93a3b5c1113df5d3a0f5' },
      profiles: [{ ...legacy, career: 3 }, fresh],
    };
    opened.db.query('INSERT INTO village_world (key, payload) VALUES (1, ?)').run(JSON.stringify(payload));

    const village = opened.store.read();
    const resident = village.profiles[0]!;
    expect(resident.career).toBe(3);
    expect(resident.xp).toBe(0);
    expect(village.profiles[1]).not.toHaveProperty('career');
    const before = resident.coins;
    const now = 1000;
    award(resident, 'fruit', now);
    resident.homePaidAt = now;
    expect(settleHome(resident, now + INCOME_MINUTE_MS)).toBe(true);
    expect(resident.coins).toBe(before + 1);
    expect(resident.xp).toBeGreaterThan(xp);
    expect(selfState(resident, now + INCOME_MINUTE_MS)).not.toHaveProperty('career');
    opened.store.write(village);
    opened.db.close();

    opened = openStore(file);
    const restored = opened.store.read();
    expect(restored.profiles[0]).toMatchObject({ career: 3, coins: before + 1, xp: resident.xp });
    expect(restored.profiles[1]).not.toHaveProperty('career');
    expect([3, 0, 4, '3', 0.5, null].map(retainedCareer)).toEqual([3, 0, undefined, undefined, undefined, undefined]);
  } finally {
    opened.db.close();
    await rm(folder, { recursive: true, force: true });
  }
});
