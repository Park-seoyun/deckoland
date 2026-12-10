import { POT_PRICE } from './content';
import type { Pocket } from './pocket';

/** One shelf in the village shop. `pocket` is where the bought goods go; `pot` is the one-off doorstep pot. */
export interface ShopItem {
  id: string;
  name: string;
  price: number;
  qty: number;
  /** Bag preview stamp (`PropsPainter.itemPreview`), when the item has one. */
  art?: string;
  pocket: keyof Pocket | 'pot';
  note: string;
}

export const SHOP_ITEMS: readonly ShopItem[] = [
  { id: 'pot', name: '화분', price: POT_PRICE, qty: 1, pocket: 'pot', note: '내 집 앞에 하나' },
  { id: 'seeds', name: '씨앗 봉투', price: 4, qty: 3, pocket: 'seeds', note: '밭에 심어요' },
  { id: 'sapling', name: '묘목', price: 10, qty: 1, art: 'tree', pocket: 'saplings', note: '나무를 심어요' },
  { id: 'flowers', name: '화단', price: 8, qty: 1, art: 'flowers', pocket: 'flowers', note: '밟고 지나가요' },
  { id: 'fence', name: '나무 울타리', price: 6, qty: 2, art: 'fence', pocket: 'fences', note: '2개 묶음' },
  { id: 'mat', name: '돗자리', price: 14, qty: 1, art: 'mat', pocket: 'mats', note: '쉬어 가는 자리' },
  { id: 'bench', name: '벤치', price: 20, qty: 1, art: 'bench', pocket: 'benches', note: '나란히 앉아요' },
  { id: 'lantern', name: '정원등', price: 18, qty: 1, art: 'lantern', pocket: 'lanterns', note: '저녁을 밝혀요' },
  { id: 'mailbox', name: '우체통', price: 30, qty: 1, art: 'mailbox', pocket: 'mailboxes', note: '편지를 받아요' },
];

export const POCKET_MAX = 99;

/** 「씨앗 봉투를」 · 「화분을」: picks 을/를 from the last syllable's final consonant. */
export function withObject(word: string): string {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  return `${word}${code >= 0 && code < 11172 && code % 28 !== 0 ? '을' : '를'}`;
}

export interface Shopper {
  coins: number;
  pocket: Pocket;
  bought: boolean;
  potted: boolean;
}

/** Buys one shelf for the shopper. Returns the error to show, or null after the purchase is applied. */
export function buyItem(who: Shopper, id: unknown): { ok: true; item: ShopItem } | { ok: false; message: string } {
  const item = SHOP_ITEMS.find((x) => x.id === id);
  if (!item) return { ok: false, message: '상점에 없는 물건이야.' };
  if (item.pocket === 'pot' && (who.bought || who.potted)) return { ok: false, message: '이미 화분을 갖고 있어.' };
  if (item.pocket !== 'pot' && who.pocket[item.pocket] + item.qty > POCKET_MAX)
    return { ok: false, message: '가방에 더 넣을 자리가 없어.' };
  if (who.coins < item.price) return { ok: false, message: `${item.price}코인이 있어야 살 수 있어.` };
  who.coins -= item.price;
  if (item.pocket === 'pot') who.bought = true;
  else who.pocket[item.pocket] += item.qty;
  return { ok: true, item };
}
