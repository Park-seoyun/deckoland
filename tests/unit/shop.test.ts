import { describe, expect, test } from 'bun:test';
import { starterPocket } from '../../src/shared/pocket';
import { buyItem, SHOP_ITEMS, withObject } from '../../src/shared/shop';

const shopper = (coins: number) => ({ coins, pocket: starterPocket(), bought: false, potted: false });

describe('village shop', () => {
  test('buying takes coins and fills the bag', () => {
    const who = shopper(10);
    const sale = buyItem(who, 'seeds');
    expect(sale.ok).toBe(true);
    expect(who.coins).toBe(10 - SHOP_ITEMS.find((x) => x.id === 'seeds')!.price);
    expect(who.pocket.seeds).toBe(starterPocket().seeds + 3);
  });

  test('refuses unknown goods, short coins, a second pot and a full bag', () => {
    expect(buyItem(shopper(99), 'dragon').ok).toBe(false);
    const poor = shopper(1);
    expect(buyItem(poor, 'bench').ok).toBe(false);
    expect(poor.coins).toBe(1);
    const potted = { ...shopper(99), potted: true };
    expect(buyItem(potted, 'pot').ok).toBe(false);
    const full = shopper(99);
    full.pocket.fences = 98;
    expect(buyItem(full, 'fence').ok).toBe(false);
    expect(full.coins).toBe(99);
  });

  test('a pot is a one-off', () => {
    const who = shopper(40);
    expect(buyItem(who, 'pot').ok).toBe(true);
    expect(who.bought).toBe(true);
    expect(buyItem(who, 'pot').ok).toBe(false);
  });

  test('object particle follows the last syllable', () => {
    expect(withObject('화분')).toBe('화분을');
    expect(withObject('씨앗 봉투')).toBe('씨앗 봉투를');
  });
});
