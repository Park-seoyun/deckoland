import { describe, expect, test } from 'bun:test';
import { forecast, resolveSky } from '../../src/client/render/weather';

/** Local wall-clock time, independent of the machine's zone: `resolveSky` reads the device clock. */
const at = (hour: number, minute = 0) => new Date(2026, 5, 1, hour, minute).getTime();

describe('auto sky', () => {
  test('follows the device clock for the time of day', () => {
    expect(resolveSky(at(4, 59), {}).time).toBe('night');
    expect(resolveSky(at(5, 0), {}).time).toBe('dawn');
    expect(resolveSky(at(6, 59), {}).time).toBe('dawn');
    expect(resolveSky(at(7, 0), {}).time).toBe('morning');
    expect(resolveSky(at(10, 59), {}).time).toBe('morning');
    expect(resolveSky(at(11, 0), {}).time).toBe('day');
    expect(resolveSky(at(16, 59), {}).time).toBe('day');
    expect(resolveSky(at(17, 0), {}).time).toBe('evening');
    expect(resolveSky(at(19, 59), {}).time).toBe('evening');
    expect(resolveSky(at(20, 0), {}).time).toBe('night');
  });

  test('the seven-day forecast matches the automatic weather on each calendar day', () => {
    const days = forecast(at(10));
    expect(days).toHaveLength(7);
    for (const day of days) {
      expect(resolveSky(day.date.getTime()).weather).toBe(day.weather);
      const late = new Date(day.date);
      late.setHours(23, 59);
      expect(resolveSky(late.getTime()).weather).toBe(day.weather);
    }
    expect(forecast(at(10), 'snow').every((day) => day.weather === 'snow')).toBe(true);
  });

  test('manual settings win over the automatic values', () => {
    expect(resolveSky(at(10, 0), { time: 'night', weather: 'snow' })).toEqual({ time: 'night', weather: 'snow' });
    expect(resolveSky(at(10, 0), { time: 'auto', weather: 'auto' }).time).toBe('morning');
  });
});
