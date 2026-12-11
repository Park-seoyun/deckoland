import { expect, test } from '@playwright/test';

test('the app window settings tab switches night mode and remembers it', async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 640 });
  await page.goto('/?test&app');
  await page.waitForFunction(() => window.deckoTest);
  await expect(page.locator('#appSettings')).toBeHidden();
  await page.evaluate(() => window.deckoTest.act('home'));
  await expect(page.locator('#appSettingsButton')).toBeVisible();
  await page.click('#appSettingsButton');
  await expect(page.locator('#appSettingsPanel')).toBeVisible();
  await expect(page.locator('#tab-update')).toBeHidden();
  await page.click('#tab-worlds');
  await expect(page.locator('#appWorlds')).toBeVisible();
  await page.click('#tab-general');
  await page.locator('#darkMode').check();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await page.reload();
  await expect(page.locator('html')).toHaveClass(/dark/);
});
