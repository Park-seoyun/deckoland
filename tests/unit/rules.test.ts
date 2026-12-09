import { describe, expect, test } from 'bun:test';
import {
  applyAction,
  cleanText,
  closeFocus,
  createProfile,
  emptySpace,
  homeOption,
  presence,
  type Space,
  selfState,
  type User,
  worldState,
} from '../../src/server/rules';
import { FOCUS_MS, GROW_MS } from '../../src/shared/content';
import { ACTION_PLACES, HOME_SPOTS, POT_SPOTS } from '../../src/shared/village';

function playerAt(x: number, y: number, coins = 8): { user: User; space: Space } {
  const profile = createProfile('hash-1', 0, '덱코');
  profile.coins = coins;
  const user: User = { profile, player: { id: 'p1', x, y } };
  return { user, space: { ...emptySpace(), profiles: [profile] } };
}

const act = (user: User, space: Space, action: string, now: number, extra: Record<string, unknown> = {}) =>
  applyAction(user, space, { id: `id-${action}-${now}`, action, ...extra }, now);

describe('village rules', () => {
  test('planting and harvesting need the farm and respect growth time', () => {
    const far = playerAt(0, 0);
    expect(act(far.user, far.space, 'plant', 1000, { index: 3 }).result).toMatchObject({
      ok: false,
      message: '텃밭에 가까이 가야 해.',
    });

    const { user, space } = playerAt(ACTION_PLACES.farm.x, ACTION_PLACES.farm.y);
    const planted = act(user, space, 'plant', 1000, { index: 3 });
    expect(planted.result.ok).toBe(true);
    expect(planted).toMatchObject({ publicChanged: true, effect: true });
    expect(space.plots[3]).toBe(1000);
    expect(space.rev).toBe(1);
    expect(act(user, space, 'plant', 1100, { index: 3 }).result.message).toBe('이미 씨앗이 심겨 있어.');
    expect(act(user, space, 'harvest', 1000 + GROW_MS - 1, { index: 3 }).result.message).toBe('아직 수확할 수 없어.');
    const harvested = act(user, space, 'harvest', 1000 + GROW_MS, { index: 3 });
    expect(harvested.result.ok).toBe(true);
    expect(user.profile.harvest).toBe(1);
    expect(space.plots[3]).toBe(0);
    expect(act(user, space, 'plant', 1200, { index: 6 }).result.message).toBe('이 텃밭 칸은 사용할 수 없어.');
    expect(act(user, space, 'plant', 1200, { index: '3' }).result.message).toBe('이 텃밭 칸은 사용할 수 없어.');
    expect(user.profile.receipts.at(-1)?.id).toBe('id-plant-1200');
  });

  test('focusing pays two coins per five seconds and hides the position', () => {
    const away = playerAt(0, 0);
    expect(act(away.user, away.space, 'focus-start', 0).result.message).toBe('내 집 앞에서 시작할 수 있어.');

    const { user, space } = playerAt(HOME_SPOTS[0]!.x, HOME_SPOTS[0]!.y);
    const start = act(user, space, 'focus-start', 10_000);
    expect(start.result.ok).toBe(true);
    expect(user.player.x).toBeUndefined();
    expect(user.profile.busyUntil).toBe(10_000 + FOCUS_MS);
    expect(presence(user, 10_001)).not.toHaveProperty('x');
    expect(worldState(space, 10_001).homes[0]).toMatchObject({ busy: true, busyUntil: 10_000 + FOCUS_MS });

    const busy = act(user, space, 'wave', 10_500);
    expect(busy.result).toMatchObject({ ok: false, message: '집중을 끝낸 뒤 할 수 있어.' });

    expect(closeFocus(user.profile, 22_000)).toBe(true);
    expect(user.profile.coins).toBe(12);
    expect(selfState(user.profile, 22_000)).toMatchObject({
      coins: 12,
      busyUntil: 10_000 + FOCUS_MS,
      focusStarted: 10_000,
    });

    const stop = act(user, space, 'focus-stop', 23_000);
    expect(stop.result.ok).toBe(true);
    expect(user.profile.busyUntil).toBe(0);
    expect(user.profile.paid).toBe(0);
    expect(user.player).toMatchObject({ x: HOME_SPOTS[0]!.x, y: HOME_SPOTS[0]!.y });
    expect(presence(user, 23_000)).toHaveProperty('x', HOME_SPOTS[0]!.x);
  });

  test('a finished session is settled on the next action and pays out exactly once', () => {
    const { user, space } = playerAt(HOME_SPOTS[0]!.x, HOME_SPOTS[0]!.y);
    act(user, space, 'focus-start', 0);
    const later = FOCUS_MS + 5_000;
    const wave = act(user, space, 'wave', later);
    expect(wave.result.ok).toBe(true);
    expect(user.profile.busyUntil).toBe(0);
    expect(user.profile.coins).toBe(8 + 12 * 2);
    expect(user.profile.paid).toBe(0);
    expect(space.rev).toBe(2);
  });

  test('buying and placing the planter pot', () => {
    const poor = playerAt(ACTION_PLACES.shop.x, ACTION_PLACES.shop.y);
    expect(act(poor.user, poor.space, 'buy-pot', 0).result.message).toBe('화분을 사려면 15코인이 필요해.');

    const { user, space } = playerAt(ACTION_PLACES.shop.x, ACTION_PLACES.shop.y, 20);
    expect(act(user, space, 'place-pot', 0).result.message).toBe('내 집 화분 자리로 가야 해.');
    user.player.x = POT_SPOTS[0]!.x;
    user.player.y = POT_SPOTS[0]!.y;
    expect(act(user, space, 'place-pot', 1).result.message).toBe('놓을 화분이 없어.');
    user.player.x = ACTION_PLACES.shop.x;
    user.player.y = ACTION_PLACES.shop.y;
    expect(act(user, space, 'buy-pot', 2).result.ok).toBe(true);
    expect(user.profile).toMatchObject({ coins: 5, bought: true, potted: false });
    expect(act(user, space, 'buy-pot', 3).result.message).toBe('이미 화분을 갖고 있어.');

    user.player.x = POT_SPOTS[0]!.x;
    user.player.y = POT_SPOTS[0]!.y;
    const placed = act(user, space, 'place-pot', 3);
    expect(placed.result.ok).toBe(true);
    expect(placed.publicChanged).toBe(true);
    expect(user.profile).toMatchObject({ bought: false, potted: true });
  });

  test('styling only accepts known values and reports whether anything changed', () => {
    const { user, space } = playerAt(0, 0);
    const unchanged = act(user, space, 'style', 0, { kind: 'red', accessory: 'none', roof: 'original', decor: 'none' });
    expect(unchanged.result.ok).toBe(true);
    expect(unchanged.publicChanged).toBe(false);

    const changed = act(user, space, 'style', 1, {
      kind: 'blue',
      accessory: 'flower',
      roof: '#df744d',
      decor: 'lamp',
      bogus: 1,
    });
    expect(changed.publicChanged).toBe(true);
    expect(user.profile).toMatchObject({ kind: 'blue', accessory: 'flower', roof: '#df744d', decor: 'lamp' });

    const rejected = act(user, space, 'style', 2, {
      kind: 'sparkle',
      accessory: 'hat',
      roof: 'not valid!',
      decor: '<b>',
    });
    expect(rejected.result.ok).toBe(true);
    expect(rejected.publicChanged).toBe(false);
    expect(user.profile).toMatchObject({ kind: 'blue', accessory: 'flower', roof: '#df744d', decor: 'lamp' });
  });

  test('waves and the fountain are range-free or range-checked effects', () => {
    const { user, space } = playerAt(0, 0);
    expect(act(user, space, 'fountain', 0).result.message).toBe('분수 가까이 가야 해.');
    expect(act(user, space, 'wave', 0)).toMatchObject({ result: { ok: true }, effect: true, publicChanged: false });
    user.player.x = undefined;
    expect(act(user, space, 'wave', 1).result.ok).toBe(false);
  });
});

describe('text and option sanitizing', () => {
  test('cleanText strips control and bidi characters and enforces length', () => {
    expect(cleanText('  안녕\u0000하세요  ', 24)).toBe('안녕 하세요');
    expect(cleanText('안녕\u0000하세요', 24)).toBe('안녕 하세요');
    expect(cleanText('a\u202eb', 24)).toBe('a b');
    expect(cleanText('x'.repeat(25), 24)).toBeNull();
    expect(cleanText('   ', 24)).toBeNull();
    expect(cleanText(42, 24)).toBeNull();
    expect(cleanText('e\u0301', 24)).toBe('é');
  });

  test('homeOption falls back on anything but slugs and hex colors', () => {
    expect(homeOption('Mint', 'original', true)).toBe('mint');
    expect(homeOption('#ABCDEF', 'original', true)).toBe('#abcdef');
    expect(homeOption('#ABCDEF', 'original')).toBe('original');
    expect(homeOption('a'.repeat(21), 'original', true)).toBe('original');
    expect(homeOption(undefined, 'lamp')).toBe('lamp');
  });
});
