import { expect, test } from '@playwright/test';

test('the packaged Windows title bar controls only its own window', async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 674 });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'platform', { value: 'Win32' });
    const calls: unknown[] = [];
    Object.defineProperty(window, 'windowControlCalls', { value: calls });
    Object.defineProperty(window, '__TAURI_INTERNALS__', {
      value: {
        invoke(command: string, args: unknown) {
          calls.push({ command, args });
          return Promise.resolve();
        },
      },
    });
  });
  await page.goto('/?test&app');
  const titlebar = page.locator('#appTitlebar');
  await expect(titlebar).toBeVisible();
  const stage = (await page.locator('#stage').boundingBox())!;
  expect(stage.y).toBe(34);
  expect(stage.height).toBe(640);
  await titlebar.getByText('Deckoland').click();
  await titlebar.getByRole('button', { name: '최소화' }).click();
  await titlebar.getByRole('button', { name: '창 닫기' }).focus();
  await page.keyboard.press('Enter');
  const calls = await page.evaluate(() => (window as unknown as { windowControlCalls: unknown[] }).windowControlCalls);
  expect(calls).toEqual(
    ['drag', 'minimize', 'close'].map((action) => ({ command: 'control_main_window', args: { action } })),
  );
});

test('web preview and packaged macOS do not draw a Windows title bar', async ({ page }) => {
  await page.goto('/?test&app');
  await expect(page.locator('#appTitlebar')).toBeHidden();
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'platform', { value: 'MacIntel' });
    Object.defineProperty(window, '__TAURI_INTERNALS__', {
      value: { invoke: () => Promise.reject(new Error('Unexpected native IPC')) },
    });
  });
  await page.reload();
  await expect(page.locator('#appTitlebar')).toBeHidden();
  expect((await page.locator('#stage').boundingBox())?.y).toBe(0);
});
