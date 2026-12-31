import { test, expect } from './fake-tv.mjs';

const open = (page, name) => page.getByRole('button', { name, exact: true }).click();

test('sheets are modal, closable three ways, and return focus', async ({ page, tv }) => {
  await tv.open();
  const opener = page.getByRole('button', { name: 'More controls' });
  const dlg = page.locator('#sheet-more');
  await opener.focus();
  await page.keyboard.press('Enter');
  await expect(dlg).toBeVisible();
  expect(await dlg.evaluate(d => d.matches(':modal'))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(dlg).toBeHidden();
  await expect(opener).toBeFocused();
  await opener.click();
  await dlg.getByRole('button', { name: 'Close' }).click();
  await expect(dlg).toBeHidden();
  await opener.click();
  await page.mouse.click(10, 10);
  await expect(dlg).toBeHidden();
  expect(tv.keys()).toEqual([]);
});

test('sheets sit at the bottom edge, in thumb reach', async ({ page, tv }) => {
  await tv.open();
  await open(page, 'More controls');
  await expect.poll(async () => {
    const b = await page.locator('#sheet-more').boundingBox();
    return Math.abs(b.y + b.height - page.viewportSize().height);
  }).toBeLessThanOrEqual(2);
});

test('more controls: channel, input, TV settings', async ({ page, tv }) => {
  await tv.open();
  await open(page, 'More controls');
  for (const n of ['Channel up', 'Channel down', 'Input / Source', 'TV settings']) await open(page, n);
  await expect.poll(() => tv.keys()).toEqual([166, 167, 178, 176]);
});

test('HDMI submenu switches inputs', async ({ page, tv }) => {
  await tv.open();
  await open(page, 'More controls');
  await open(page, 'HDMI inputs');
  for (const n of [1, 2, 3, 4]) await open(page, `HDMI ${n}`);
  await expect.poll(() => tv.posts().filter(p => p.startsWith('/api/hdmi/'))).toEqual([1, 2, 3, 4].map(n => `/api/hdmi/${n}`));
});

test('HDMI nicknames are saved on the server and survive a reload', async ({ page, tv }) => {
  await tv.open();
  await open(page, 'Remote settings');
  await page.getByRole('textbox', { name: 'HDMI 3' }).fill('Apple TV');
  await page.keyboard.press('Escape');
  await expect.poll(() => tv.names).toEqual({ 3: 'Apple TV' });
  await page.evaluate(() => localStorage.clear());        // as another device would see it
  await page.reload();
  await open(page, 'Inputs');
  await page.getByRole('button', { name: /^Apple TV/ }).click();
  await expect.poll(() => tv.posts()).toContain('/api/hdmi/3');
  await page.keyboard.press('Escape');
  await open(page, 'Remote settings');
  await page.getByRole('textbox', { name: 'HDMI 3' }).fill('');
  await page.keyboard.press('Escape');
  await expect.poll(() => tv.names).toEqual({});
  await open(page, 'Inputs');
  await expect(page.getByRole('button', { name: 'Rename' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'HDMI 3', exact: true })).toBeVisible();
});

test('names saved in the browser move to the server', async ({ page, tv }) => {
  await tv.open({ storage: { 'tvr.hdmi': { 2: 'Xbox' } } });
  await expect.poll(() => tv.names).toEqual({ 2: 'Xbox' });
});

test('a sheet sits on top of the on-screen keyboard', async ({ page, tv }) => {
  // Playwright has no on-screen keyboard: stand in a visual viewport that shrinks like one.
  await page.addInitScript(() => {
    const vv = Object.assign(new EventTarget(), { offsetTop: 0, scale: 1, covered: 0 });
    Object.defineProperty(vv, 'height', { get: () => innerHeight - vv.covered });
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: vv });
  });
  await tv.open();
  await open(page, 'Remote settings');
  const field = page.getByRole('textbox', { name: 'HDMI 4' });
  await field.focus();
  const keyboard = px => page.evaluate(px => { visualViewport.covered = px; visualViewport.dispatchEvent(new Event('resize')); }, px);
  const bottom = async loc => { const b = await loc.boundingBox(); return b.y + b.height; };
  const full = page.viewportSize().height;
  await keyboard(300);
  await expect.poll(async () => Math.abs(await bottom(page.locator('#sheet-set')) - (full - 300))).toBeLessThanOrEqual(2);
  await expect.poll(async () => await bottom(field)).toBeLessThanOrEqual(full - 300);
  await keyboard(0);
  await expect.poll(async () => Math.abs(await bottom(page.locator('#sheet-set')) - full)).toBeLessThanOrEqual(2);
});

test('channel numpad, by tap and by keyboard', async ({ page, tv }) => {
  await tv.open();
  await open(page, 'More controls');
  await open(page, 'Channel numbers');
  await open(page, '4');
  await page.keyboard.press('0');
  await expect.poll(() => tv.keys()).toEqual([11, 7]);
});

test('live typing sends characters, backspace and enter', async ({ page, tv }) => {
  await tv.open();
  await open(page, 'Type on TV');
  const input = page.getByRole('textbox', { name: 'Text to type on the TV' });
  await expect(input).toBeFocused();
  await input.pressSequentially('hi');
  await input.press('Backspace');
  await input.press('Enter');
  await expect.poll(() => tv.keys()).toEqual([67, 66]);
  expect(tv.calls.filter(c => c.path === '/api/text').map(c => JSON.parse(c.body).text)).toEqual(['h', 'i']);
});

test('offline: banner with a working Retry', async ({ page, tv }) => {
  tv.online = false;
  await tv.open();
  await expect(page.locator('#banner')).toBeVisible();
  tv.online = true;
  await open(page, 'Retry');
  await expect(page.locator('#banner')).toBeHidden();
});

test('errors are visible above an open sheet', async ({ page, tv }) => {
  await tv.open();
  await open(page, 'More controls');
  tv.online = false;
  await open(page, 'Channel up');
  await expect(page.locator('#toast')).toBeVisible();
  expect(await page.locator('#toast').evaluate(t => t.matches(':popover-open'))).toBe(true);
});

for (const supported of [true, false]) {
  test(`haptics setting ${supported ? 'shown' : 'explained'} when vibration ${supported ? 'works' : 'is missing'}`, async ({ page, tv }) => {
    await page.addInitScript(ok => {
      Object.defineProperty(Navigator.prototype, 'vibrate', { configurable: true, value: ok ? () => true : undefined });
    }, supported);
    await tv.open();
    await open(page, 'Remote settings');
    await expect(page.getByRole('checkbox', { name: 'Haptic feedback' })).toBeVisible({ visible: supported });
    await expect(page.locator('#haptics-note')).toBeVisible({ visible: !supported });
  });
}
