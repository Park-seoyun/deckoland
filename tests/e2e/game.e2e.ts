import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, expect, type Page, test } from '@playwright/test';

const TERRAIN = { w: 1672, h: 941 };

async function boot(page: Page, url: string): Promise<void> {
  await page.goto(url);
  await page.waitForFunction(() => window.deckoTest && document.getElementById('loading')!.hidden === true);
  // A failed image load would show up as Phaser's 64x64 placeholder.
  expect(await page.evaluate(() => window.deckoTest.imageSizes().terrain)).toEqual(TERRAIN);
}

async function holdKey(page: Page, key: string, ms: number): Promise<void> {
  await page.keyboard.down(key);
  await page.waitForTimeout(ms);
  await page.keyboard.up(key);
}

async function join(page: Page, room: string, name: string): Promise<void> {
  await page.click('#net');
  await page.fill('#room', room);
  await page.fill('#nickname', name);
  await page.click('#joinForm button.hudbtn.green');
  await page.waitForFunction(() => window.deckoTest.get().netStatus === 'online');
}

test('solo loop: walk, plant, harvest, focus and restyle with real input', async ({ page }, testInfo) => {
  await boot(page, '/?test');
  // Records whether this run exercised WebGL (AUTO's first choice) or the Canvas fallback.
  testInfo.annotations.push({ type: 'renderer', description: await page.evaluate(() => window.deckoTest.renderer()) });
  const start = await page.evaluate(() => window.deckoTest.get().p);
  await holdKey(page, 'ArrowRight', 500);
  expect((await page.evaluate(() => window.deckoTest.get().p)).x).toBeGreaterThan(start.x + 20);

  // Walk to the farm through the planned route, then plant with E.
  expect(await page.evaluate(() => window.deckoTest.go(window.deckoTest.places.farm!))).toBe(true);
  await page.waitForFunction(() => window.deckoTest.get().route === 0);
  expect(await page.textContent('#where')).toBe('내 텃밭');
  await page.keyboard.press('e');
  await expect.poll(() => page.evaluate(() => window.deckoTest.get().plots.some((stamp) => stamp > 0))).toBe(true);
  await expect(page.locator('#go')).toHaveText('자라는 중');
  await expect(page.locator('#go')).toBeDisabled();

  // Crops mature after fourteen seconds.
  await expect(page.locator('#go')).toHaveText('수확하기', { timeout: 20_000 });
  await page.keyboard.press('e');
  await expect.poll(() => page.evaluate(() => window.deckoTest.get().plots.every((stamp) => stamp === 0))).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('solo-harvested.png') });

  // Restyle through the drawer.
  await page.click('#wardrobe');
  await page.selectOption('#kind', 'blue');
  await page.selectOption('#accessory', 'leaf');
  await page.click('#saveStyle');
  await expect.poll(() => page.evaluate(() => window.deckoTest.get().kind)).toBe('blue');
  await expect(page.locator('#drawer')).toBeHidden();

  // Focus at home pays coins and ends from the HUD button.
  expect(
    await page.evaluate(() => window.deckoTest.go(window.deckoTest.places.home!, () => window.deckoTest.act('home'))),
  ).toBe(true);
  await expect.poll(() => page.evaluate(() => window.deckoTest.get().start > 0)).toBe(true);
  await expect(page.locator('#stage')).toHaveClass(/in-focus/);
  await expect(page.locator('#timer')).toHaveText(/^[01]:\d\d$/);
  await expect
    .poll(() => page.evaluate(() => window.deckoTest.get().coins), { timeout: 12_000 })
    .toBeGreaterThanOrEqual(10);
  await page.waitForTimeout(1200);
  await page.screenshot({ path: testInfo.outputPath('solo-focus.png') });
  await page.click('#focus');
  await expect.poll(() => page.evaluate(() => window.deckoTest.get().start)).toBe(0);
  await expect(page.locator('#stage')).not.toHaveClass(/in-focus/);
});

test('shared space: two players see each other, wave, chat and share the farm', async ({ browser }, testInfo) => {
  const room = `e2e-${Date.now().toString(36)}`;
  const first = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const second = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const a = await first.newPage();
  const b = await second.newPage();
  await boot(a, '/?test');
  await boot(b, '/?test');
  await join(a, room, '덱코');
  await join(b, room, '민트');
  expect(await a.evaluate(() => window.deckoTest.get().slot)).toBe(0);
  expect(await b.evaluate(() => window.deckoTest.get().slot)).toBe(1);
  await expect.poll(() => a.evaluate(() => window.deckoTest.get().peers.map((p) => p.name))).toEqual(['민트']);
  await expect(a.locator('#spaceCount')).toHaveText('2명');

  // Player two crosses the bridge to player one's door and waves.
  expect(await b.evaluate(() => window.deckoTest.go({ x: 470, y: 440 }))).toBe(true);
  await expect(b.locator('#wave')).toBeVisible({ timeout: 30_000 });
  await b.waitForFunction(() => window.deckoTest.get().route === 0);
  await b.click('#wave');
  await expect(a.locator('#spaceEvent')).toContainText('민트님이 인사했어.');
  await a.screenshot({ path: testInfo.outputPath('shared-meet.png') });

  // Chat from the second player shows as a badge on the first.
  await b.click('#chatToggle');
  await b.fill('#chatInput', '같은 마을에서 안녕');
  await b.press('#chatInput', 'Enter');
  await expect(b.locator('#log')).toContainText('같은 마을에서 안녕');
  await expect(a.locator('#chatToggle')).toHaveText('채팅 1');

  // A shared plot changes for everyone. (Close the chat first: E is a letter while its input has focus.)
  await b.keyboard.press('Escape');
  await expect(b.locator('#chat')).toBeHidden();
  expect(await b.evaluate(() => window.deckoTest.go(window.deckoTest.places.farm!))).toBe(true);
  await b.waitForFunction(() => window.deckoTest.get().route === 0);
  await b.keyboard.press('e');
  await expect.poll(() => a.evaluate(() => window.deckoTest.get().plots.some((stamp) => stamp > 0))).toBe(true);
  await expect(a.locator('#spaceEvent')).toContainText('민트님이 씨앗을 심었어.');

  // Leaving returns to the solo village.
  await a.click('#net');
  await a.click('#leaveSpace');
  expect(await a.evaluate(() => window.deckoTest.get().netStatus)).toBe('solo');
  await expect(a.locator('#net')).toHaveText('혼자');
  await first.close();
  await second.close();
});

test('single-file build runs offline and refuses to join a space', async ({ page }, testInfo) => {
  const file = pathToFileURL(path.resolve('덱코랜드 - 플레이.html')).href;
  await boot(page, `${file}?test`);
  expect(await page.evaluate(() => document.getElementById('net')!.textContent)).toBe('혼자');
  await page.click('#net');
  await page.fill('#room', 'garden');
  await page.fill('#nickname', '덱코');
  await page.click('#joinForm button.hudbtn.green');
  await expect(page.locator('#note')).toHaveText('이 파일은 혼자 플레이할 수 있어. 함께 하려면 동봉된 서버를 실행해.');
  expect(await page.evaluate(() => window.deckoTest.get().netStatus)).toBe('solo');
  await page.screenshot({ path: testInfo.outputPath('offline-file.png') });
});

// Playwright requires the fixtures object to be destructured even when unused.
// biome-ignore lint/correctness/noEmptyPattern: see above
test('falls back to the Canvas renderer where WebGL is unavailable', async ({}, testInfo) => {
  const browser = await chromium.launch({ args: ['--disable-webgl', '--disable-webgl2', '--disable-3d-apis'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    await boot(page, '/?test');
    expect(await page.evaluate(() => window.deckoTest.renderer())).toBe('canvas');
    await holdKey(page, 'ArrowRight', 300);
    expect(await page.evaluate(() => window.deckoTest.get().p.x)).toBeGreaterThan(468);
    await page.screenshot({ path: testInfo.outputPath('canvas-fallback.png') });
  } finally {
    await browser.close();
  }
});
