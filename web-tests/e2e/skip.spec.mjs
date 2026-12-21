import { test, expect } from './fake-tv.mjs';

for (const nav of ['dpad', 'swipe']) {
  test(`skip buttons press an arrow three times in ${nav} mode`, async ({ page, tv }) => {
    await tv.open({ storage: { 'tvr.prefs': { nav } } });
    await page.getByRole('button', { name: 'Forward 30 seconds' }).click();
    await expect.poll(() => tv.keys()).toEqual([22, 22, 22]);
    await page.waitForTimeout(400);
    tv.reset();
    await page.getByRole('button', { name: 'Back 30 seconds' }).click();
    await expect.poll(() => tv.keys()).toEqual([21, 21, 21]);
  });
}
