import { describe, expect, test } from 'bun:test';
import { clientMessageSchema, homeOptionSchema } from '../../src/shared/protocol';

describe('client message schema', () => {
  test('accepts the messages the client sends', () => {
    expect(clientMessageSchema.safeParse({ type: 'join', room: 'garden', name: '덱코', token: 'abc' }).success).toBe(
      true,
    );
    expect(clientMessageSchema.safeParse({ type: 'move', x: 481, y: 603 }).success).toBe(true);
    expect(clientMessageSchema.safeParse({ type: 'chat', text: '안녕' }).success).toBe(true);
    expect(clientMessageSchema.safeParse({ type: 'sync' }).success).toBe(true);
    expect(clientMessageSchema.safeParse({ type: 'action', id: 'p1', action: 'plant', index: 3 }).success).toBe(true);
    expect(
      clientMessageSchema.safeParse({ type: 'action', id: 's', action: 'style', kind: 'blue', roof: 'mint' }).success,
    ).toBe(true);
  });

  test('ignores unknown fields instead of rejecting the message', () => {
    const parsed = clientMessageSchema.parse({ type: 'move', x: 1, y: 2, busy: false, extra: 1 });
    expect(parsed).toEqual({ type: 'move', x: 1, y: 2 });
  });

  test('rejects malformed actions, positions and unknown types', () => {
    expect(clientMessageSchema.safeParse({ type: 'action', id: 'bad id!', action: 'wave' }).success).toBe(false);
    expect(clientMessageSchema.safeParse({ type: 'action', id: 'ok', action: 42 }).success).toBe(false);
    expect(clientMessageSchema.safeParse({ type: 'move', x: '1', y: 2 }).success).toBe(false);
    expect(clientMessageSchema.safeParse({ type: 'teleport', x: 1, y: 2 }).success).toBe(false);
    expect(clientMessageSchema.safeParse(null).success).toBe(false);
    // Action payload fields stay loose: the rules report a bad index as a failed result rather than dropping it.
    expect(clientMessageSchema.safeParse({ type: 'action', id: 'ok', action: 'plant', index: '3' }).success).toBe(true);
  });

  test('home options are short slugs or hex colors', () => {
    expect(homeOptionSchema.safeParse('mint').success).toBe(true);
    expect(homeOptionSchema.safeParse('#df744d').success).toBe(true);
    expect(homeOptionSchema.safeParse('Mint').success).toBe(false);
    expect(homeOptionSchema.safeParse('<script>').success).toBe(false);
  });
});
