import { describe, expect, test } from 'bun:test';
import { resolveSky, type WeatherKind } from '../../src/client/render/weather';

/** Local wall-clock time, independent of the machine's zone: `resolveSky` reads the device clock. */
const at = (hour: number, minute = 0) => new Date(2026, 5, 1, hour, minute).getTime();

describe('auto sky', () => {
  test('follows the device clock for the time of day', () => {
    expect(resolveSky(at(10, 0), {}).time).toBe('day');
    expect(resolveSky(at(16, 59), {}).time).toBe('day');
    expect(resolveSky(at(17, 0), {}).time).toBe('evening');
    expect(resolveSky(at(19, 59), {}).time).toBe('evening');
    expect(resolveSky(at(20, 0), {}).time).toBe('night');
    expect(resolveSky(at(5, 59), {}).time).toBe('night');
  });

  test('cycles the forecast every ten minutes', () => {
    const period = 10 * 60 * 1000;
    const sequence: WeatherKind[] = ['clear', 'rain', 'clear', 'snow', 'rain', 'clear'];
    const base = at(10, 0);
    const first = Math.floor(base / period);
    const kinds = [0, 1, 2, 3, 4, 5, 6].map((i) => resolveSky(base + i * period, {}).weather);
    expect(kinds).toEqual([0, 1, 2, 3, 4, 5, 6].map((i) => sequence[(first + i) % sequence.length]!));
  });

  test('manual settings win over the automatic values', () => {
    expect(resolveSky(at(10, 0), { time: 'night', weather: 'snow' })).toEqual({ time: 'night', weather: 'snow' });
    expect(resolveSky(at(10, 0), { time: 'auto', weather: 'auto' }).time).toBe('day');
  });
});
