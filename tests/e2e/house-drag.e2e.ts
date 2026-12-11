import { expect, test } from '@playwright/test';

test('dragging the sitting Decko out of the app window sends it for a walk', async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 640 });
  await page.goto('/?test&app');
  await page.waitForFunction(() => window.deckoTest);
  await page.evaluate(() => window.deckoTest.act('home'));
  await page.waitForTimeout(2500);
  await expect(page.getByRole('button', { name: '산책가기' })).toBeVisible();
  // A short drag only lifts the Decko; it settles back and nothing happens.
  await page.mouse.move(255, 285);
  await page.mouse.down();
  await page.mouse.move(265, 300, { steps: 4 });
  await page.mouse.up();
  await expect(page.locator('#note')).not.toContainText('산책');
  // Pulling it far enough starts the walk (the browser preview only says it needs the desktop app).
  await page.mouse.move(255, 285);
  await page.mouse.down();
  await page.mouse.move(150, 150, { steps: 8 });
  await page.mouse.up();
  await expect(page.locator('#note')).toContainText('산책은 데스크톱 앱에서 할 수 있어요');
});
