import { expect, test } from '@playwright/test';

for (const theme of ['light', 'dark']) {
  test(`join and avatar customisation fit the viewport in ${theme} mode`, async ({ page }) => {
    await page.goto('/?visual-test=join');
    await page.evaluate((value) => document.documentElement.setAttribute('data-theme', value), theme);
    await expect(page.getByRole('heading', { name: 'Take a seat' })).toBeVisible();
    await page.getByLabel('Your name', { exact: true }).fill('Sam');
    await page.getByLabel('Room code', { exact: true }).fill('ABCD');
    await expect(page.getByRole('button', { name: 'Join room', exact: true })).toBeEnabled();
    const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    expect(await fits()).toBe(true);
    await page.waitForTimeout(450);
    await page.screenshot({ path: test.info().outputPath(`join-${theme}.png`), fullPage: true });
    await page.getByRole('button', { name: 'Customise' }).click();
    await page.waitForTimeout(350);
    expect(await fits()).toBe(true);
    await page.screenshot({ path: test.info().outputPath('avatar-expanded.png'), fullPage: true });
    await page.getByRole('button', { name: 'Save avatar' }).click();
    await page.getByRole('button', { name: 'Create a room' }).click();
    await expect(page.getByRole('button', { name: 'Create room', exact: true })).toBeEnabled();
    await page.getByLabel(/Team name/).fill('W'.repeat(40));
    await page.locator('.sp-join-card').evaluate(async card => {
      await Promise.all(card.getAnimations({ subtree: true }).map(animation => animation.finished));
    });
    await expect(page.getByRole('button', { name: 'Create room', exact: true })).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: test.info().outputPath(`create-team-${theme}.png`), fullPage: true });
    expect(await fits()).toBe(true);
    const inputSize = await page.getByLabel('Your name', { exact: true }).evaluate(el => parseFloat(getComputedStyle(el).fontSize));
    if (page.viewportSize()!.width < 560) expect(inputSize).toBeGreaterThanOrEqual(16);
  });
}

for (const count of [3, 6]) {
  test(`a hand of ${count} recent rooms fits the viewport and stays tappable`, async ({ page }) => {
    await page.goto(`/?visual-test=join&rooms=${count}`);
    await expect(page.getByRole('heading', { name: 'Your recent rooms' })).toBeVisible();
    const cards = page.getByRole('button', { name: /^Rejoin room|is closed\./ });
    await expect(cards).toHaveCount(count);
    // Live statuses arrive after the harness's stubbed delay.
    await expect(page.getByRole('button', { name: /Rejoin room KXPT\. \d here/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Room ZHLV is closed/ })).toHaveAttribute('aria-disabled', 'true');
    const box = (await cards.first().boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.waitForTimeout(450);
    await page.screenshot({ path: test.info().outputPath(`recent-rooms-${count}.png`), fullPage: true });
    await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
    await page.screenshot({ path: test.info().outputPath(`recent-rooms-${count}-dark.png`), fullPage: true });
    await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'));
    await cards.first().hover();
    await page.waitForTimeout(250);
    await page.screenshot({ path: test.info().outputPath(`recent-rooms-${count}-hover.png`), fullPage: true });
    await page.getByRole('button', { name: 'Forget room KXPT' }).click();
    await expect(cards).toHaveCount(count - 1);
  });
}

test('voting cards remain usable after the surface refresh', async ({ page }) => {
  await page.goto('/?visual-test=room&seats=8');
  await expect(page.getByRole('button', { name: 'Reveal votes', exact: true })).toBeVisible();
  const card = page.getByRole('group', { name: 'Your vote' }).getByRole('button').first();
  expect((await card.boundingBox())!.width).toBeGreaterThanOrEqual(44);
  await page.screenshot({ path: test.info().outputPath('room.png'), fullPage: true });
});

test('local preview shows ten players and four observers', async ({ page }) => {
  await page.goto('/?visual-test=join');
  await page.getByRole('link', { name: 'Preview 10 players and 4 observers' }).click();
  await expect(page).toHaveURL(/seats=10&observers=4/);
  await expect(page.getByText('Player 1 (you)', { exact: true })).toBeVisible();
  await expect(page.getByText('Player 10', { exact: true })).toBeVisible();
  for (let i = 11; i <= 14; i++) await expect(page.getByText(`Player ${i}`, { exact: true })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('ten-players-four-observers.png'), fullPage: true });
});

test('waiting players have direct nudge actions that disappear on reveal', async ({ page }) => {
  await page.goto('/?visual-test=room&seats=10&observers=4&voted=6');
  const nudge = page.getByRole('button', { name: 'Nudge Player 7 to vote', exact: true });
  await nudge.click();
  await expect(page.getByRole('status')).toContainText('Preview: nudged Player 7');
  await page.screenshot({ path: test.info().outputPath('waiting-players.png'), fullPage: true });
  await page.getByRole('button', { name: 'Reveal votes', exact: true }).click();
  await expect(nudge).toHaveCount(0);
});

test('observer tray and in-room avatar editor fit the viewport', async ({ page }) => {
  await page.goto('/?visual-test=room&seats=10&observers=4&observer=1');
  await page.getByRole('button', { name: 'You', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Edit avatar' }).click();
  const editor = page.getByRole('dialog', { name: 'Your look at the table' });
  await expect(editor).toBeVisible();
  await expect(editor.getByRole('button', { name: 'Save avatar' })).toBeInViewport();
  await page.screenshot({ path: test.info().outputPath('avatar-editor.png'), fullPage: true });
  await editor.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.getByRole('button', { name: 'You', exact: true })).toBeFocused();
  await page.getByRole('button', { name: 'Games' }).click();
  await page.getByRole('menuitem', { name: /Throw something/ }).click();
  const tray = page.getByRole('dialog', { name: 'From the observer rail' });
  await expect(tray.getByRole('button')).toHaveCount(6);
  await expect(tray.getByRole('button', { name: 'Stale pastry' })).toBeInViewport();
  await page.screenshot({ path: test.info().outputPath('observer-tray.png'), fullPage: true });
});

test('late voting stays usable after early reveal', async ({ page }) => {
  await page.goto('/?visual-test=room&seats=10&observers=4&voted=6&revealed=1&me=p6');
  await expect(page.getByText('Still time for your estimate')).toBeVisible();
  const card = page.getByRole('group', { name: 'Your vote' }).getByRole('button', { name: '8', exact: true });
  await expect(card).toBeInViewport();
  await page.screenshot({ path: test.info().outputPath('late-vote.png'), fullPage: true });
  await card.click();
  await expect(page.getByText('Still time for your estimate')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Start next round' })).toBeVisible();
});

for (const theme of ['light', 'dark']) {
  test(`maximum team name preserves room controls in ${theme}`, async ({ page }) => {
    const name = 'W'.repeat(40);
    await page.goto(`/?visual-test=room&host=1&teamName=${name}`);
    await page.evaluate(value => document.documentElement.setAttribute('data-theme', value), theme);
    const copy = page.getByRole('button', { name: /Copy shareable invite link/ });
    expect((await copy.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await expect(page.getByTitle(name)).toBeVisible();
    const rename = page.getByRole('button', { name: /^Rename team/ });
    await rename.click();
    await expect(page.getByRole('dialog', { name: 'Rename team' })).toBeVisible();
    await page.getByLabel(/Team name/).fill(name);
    await page.screenshot({ path: test.info().outputPath(`rename-team-${theme}.png`), fullPage: true });
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(rename).toBeFocused();
    await page.screenshot({ path: test.info().outputPath(`room-team-${theme}.png`), fullPage: true });
  });
}

test('team names edit from the header without a rename menu or modal', async ({ page }) => {
  await page.goto('/?visual-test=room&teamName=Trailblazers');
  const rename = page.getByRole('button', { name: 'Rename team Trailblazers', exact: true });
  await rename.click();
  const editor = page.getByRole('dialog', { name: 'Rename team' });
  const bounds = (await editor.boundingBox())!;
  const anchor = (await rename.boundingBox())!;
  expect(bounds.y).toBeGreaterThanOrEqual(anchor.y + anchor.height);
  expect(bounds.x).toBeGreaterThanOrEqual(0);
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  await page.getByRole('textbox', { name: 'Team name', exact: true }).fill('New team');
  await page.getByRole('textbox', { name: 'Team name', exact: true }).press('Enter');
  await expect(editor).toBeHidden();
  await expect(page.getByRole('button', { name: 'Rename team New team', exact: true })).toBeFocused();
  await page.getByRole('button', { name: 'Rename team New team', exact: true }).click();
  await page.getByRole('textbox', { name: 'Team name', exact: true }).fill('Discard this');
  await page.keyboard.press('Escape');
  await expect(editor).toBeHidden();
  await expect(page.getByRole('button', { name: 'Rename team New team', exact: true })).toBeFocused();
  // On desktop the ☰ holds progress and games only; renaming stays in the header.
  if (page.viewportSize()!.width > 900) {
    await page.getByRole('button', { name: 'Room menu', exact: true }).click();
    await expect(page.getByRole('menuitem', { name: /rename/i })).toHaveCount(0);
  }
});

test('the primary action fits before scrolling and the editor leaves the form in place', async ({ page }) => {
  await page.goto('/?visual-test=join');
  const submit = page.getByRole('button', { name: 'Join room', exact: true });
  await expect(submit).toBeInViewport({ ratio: 1 });
  const heading = page.getByRole('heading', { level: 1 });
  await page.evaluate(() => document.fonts.ready);
  const before = await heading.boundingBox();
  await page.getByRole('button', { name: 'Customise your avatar' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  expect(await heading.boundingBox()).toEqual(before);
  await page.keyboard.press('Escape');
  await expect(submit).toBeVisible();
});

test('a full round keeps results and the next action visible', async ({ page }) => {
  await page.goto('/?visual-test=room&controls=0&teamName=Trailblazers&names=Sam,Maya,Alex,Finn,Jo,Chris,Nina,Theo&tickets=demo');
  await page.evaluate(() => document.documentElement.dataset.theme = 'dark');
  await page.getByRole('button', { name: 'Tickets 6' }).click();
  await page.getByRole('button', { name: /^WEB-142 .*Keep filters/ }).click();
  await page.getByRole('button', { name: 'Start estimating' }).click();
  await page.getByRole('button', { name: '5', exact: true }).click();
  await expect(page.getByText('You voted 5')).toBeVisible();
  await expect(page.getByText(/8\/8 voted|Everyone voted/).first()).toBeVisible({ timeout: 10000 });
  await page.mouse.move(0, 0);
  await page.screenshot({ path: test.info().outputPath('voting.png') });
  await page.getByRole('button', { name: 'Reveal votes' }).click();
  await expect(page.getByText('Most picked · 5')).toBeVisible();
  await expect(page.getByRole('button', { name: /Start next ticket/ })).toBeInViewport({ ratio: 1 });
  await page.waitForTimeout(750);
  const dock = (await page.locator('.sp-voting-dock').boundingBox())!;
  for (const avatar of await page.locator('.sp-seat-grounded img').all()) {
    const bounds = (await avatar.boundingBox())!;
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(dock.y);
  }
  await page.screenshot({ path: test.info().outputPath('results.png') });
});

test('eight different estimates fit on one line on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?visual-test=room&controls=0&seats=10&voted=8&observers=4&revealed=1');
  await expect(page.getByRole('button', { name: 'Start next round' })).toBeInViewport({ ratio: 1 });
  const bars = page.locator('.sp-dist-column');
  await expect(bars).toHaveCount(8);
  expect(await bars.evaluateAll(nodes => new Set(nodes.map(node => (node as HTMLElement).offsetTop)).size)).toBe(1);
});

test('switching modes anchors the wordmark and shared fields throughout the transition', async ({ page }) => {
  await page.goto('/?visual-test=join');
  await page.getByLabel('Room code').fill('ABCD');
  await page.evaluate(() => document.fonts.ready);
  const anchors = '.sp-wordmark, .sp-join-intro, .sp-join-modes, #join-name, .sp-role';
  const positions = await page.locator(anchors).evaluateAll(nodes => nodes.map(n => n.getBoundingClientRect().top));
  for (const mode of ['Create a room', 'Join a room']) {
    await page.getByRole('button', { name: mode, exact: true }).click();
    const movement = await page.evaluate(async ({ anchors, positions }) => {
      let delta = 0;
      const start = performance.now();
      do {
        await new Promise(requestAnimationFrame);
        document.querySelectorAll(anchors).forEach((node, i) => {
          delta = Math.max(delta, Math.abs(positions[i] - node.getBoundingClientRect().top));
        });
      } while (performance.now() - start < 350);
      return delta;
    }, { anchors, positions });
    expect(movement).toBeLessThan(1);
    if (mode === 'Create a room') await page.getByLabel(/Team name/).fill('Orchard');
  }
  await expect(page.getByLabel('Room code')).toHaveValue('ABCD');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.getByRole('button', { name: 'Create a room' }).click();
  await expect(page.getByLabel(/Team name/)).toHaveValue('Orchard');
  await expect(page.locator('.sp-mode-slot > div:not([inert])')).toHaveCSS('opacity', '1');
});
