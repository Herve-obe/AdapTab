// Journeys of docs/SPEC.md section 11.4.
import { statSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { horizontalOverflow, openDemo, seedProfile, serveDist, tabTo, TAB_TEXT } from './helpers';

const TABS = ['adapt', 'tuner', 'chords', 'settings'] as const;

test('1. the first launch creates the profile and a reload finds it again', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('onboarding')).toBeVisible();
  await page.getByTestId('finger-2').click();
  await expect(page.getByTestId('finger-2')).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('onboarding-next').click();
  await page.getByTestId('onboarding-next').click();
  await page.getByTestId('onboarding-finish').click();
  await expect(page.getByTestId('onboarding')).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId('onboarding')).toHaveCount(0);
  await page.goto('/#settings');
  await expect(page.getByTestId('settings-profile-summary')).toContainText('(2)');
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('adaptab.profile.v1') ?? '{}'));
  expect(stored.profile.unavailable).toEqual([2]);
  expect(stored.onboarded).toBe(true);
});

test('2. a demo adapted at the Playable first level has no unplayable note and no finger 2', async ({ page }) => {
  await seedProfile(page);
  for (const demo of ['melody', 'open-chords', 'barre-chords'] as const) {
    await openDemo(page, demo);
    await expect(page.getByRole('radio', { name: 'Jouable avant tout' })).toBeChecked();
    await expect(page.getByTestId('count-unplayable')).toHaveText('0');
    const fingers = await page.locator('[data-testid=score-adapted] .mk-finger').allTextContents();
    expect(fingers.length).toBeGreaterThan(10);
    expect(fingers).not.toContain('2');
  }
});

test('3. original and adapted switch, level change, Guitar Pro and text exports', async ({ page }) => {
  await seedProfile(page);
  await openDemo(page, 'barre-chords');
  await page.getByRole('radio', { name: 'Originale' }).check({ force: true });
  await expect(page.getByTestId('score-original')).toBeVisible();
  await expect(page.getByTestId('score-adapted')).toHaveCount(0);
  await page.getByRole('radio', { name: 'Adaptée seule' }).check({ force: true });
  await expect(page.getByTestId('score-adapted')).toBeVisible();
  await expect(page.getByTestId('score-original')).toHaveCount(0);

  const before = await page.getByTestId('count-moved').textContent();
  await page.getByRole('radio', { name: 'Doigtés seulement' }).check({ force: true });
  await expect(page.getByTestId('count-moved')).toHaveText('0');
  await page.getByRole('radio', { name: 'Jouable avant tout' }).check({ force: true });
  await expect(page.getByTestId('count-moved')).toHaveText(before ?? '');
  await expect(page.getByTestId('scores')).toHaveAttribute('data-computing', 'false');

  for (const [kind, extension] of [['gp', '.gp'], ['txt', '.txt']] as const) {
    const waiting = page.waitForEvent('download');
    await page.getByTestId(`export-${kind}`).click();
    const download = await waiting;
    expect(download.suggestedFilename()).toContain('adaptab');
    expect(download.suggestedFilename().endsWith(extension)).toBe(true);
    const path = await download.path();
    expect(statSync(path).size).toBeGreaterThan(200);
  }
});

test('4. a pasted text tablature is displayed and adapted', async ({ page }) => {
  await seedProfile(page);
  await page.goto('/#adapt');
  await page.getByTestId('import-paste').fill(TAB_TEXT);
  await page.getByTestId('import-paste-read').click();
  await page.getByTestId('report').waitFor();
  await expect(page.locator('[data-testid=score-adapted] .mk-finger').first()).toBeVisible();
  await expect(page.getByTestId('count-unplayable')).toHaveText('0');
  const fingers = await page.locator('[data-testid=score-adapted] .mk-finger').allTextContents();
  expect(fingers).not.toContain('2');
  await expect(page.getByRole('radio', { name: 'Partition' })).toBeDisabled();
});

test('5. Chords tab, F major: the first card does not use finger 2 and has its text equivalent', async ({ page }) => {
  await seedProfile(page);
  await page.goto('/#chords');
  await page.getByTestId('chord-root').selectOption('5');
  await page.getByTestId('chord-type').selectOption('');
  const card = page.getByTestId('chord-card').first();
  await expect(card).toBeVisible();
  const fingers = (await card.getAttribute('data-fingers')) ?? '';
  expect(fingers.length).toBeGreaterThan(0);
  expect(fingers.split(',')).not.toContain('2');
  const text = (await card.getByTestId('chord-text').textContent()) ?? '';
  expect(text.length).toBeGreaterThan(20);
  await expect(card.getByTestId('chord-compact')).not.toBeEmpty();
});

test('6. the tuner fed by a 110 Hz file shows A within 3 cents', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'The fake audio device only exists in Chromium (11.4, point 6).');
  await seedProfile(page);
  await page.goto('/#tuner');
  await page.getByTestId('tuner-start').click();
  await expect(page.getByTestId('tuner-note')).toContainText('La', { timeout: 15_000 });
  await expect
    .poll(async () => {
      const cents = Number(((await page.getByTestId('tuner-cents').textContent()) ?? '').replace('−', '-').replace(',', '.').replace(/[^0-9.+-]/g, ''));
      return Number.isFinite(cents) ? Math.abs(cents) : 99;
    }, { timeout: 15_000 })
    .toBeLessThan(3);
});

test('7. after a first visit the application reloads without network', async ({ page, context, browserName }) => {
  // The built application is served by a server of this test, which is then
  // stopped: nothing can come from the network any more, in every engine.
  const server = await serveDist();
  try {
    await seedProfile(page);
    await page.goto(`${server.url}/`);
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    // Lets the service worker finish caching the application files.
    await page.waitForFunction(async () => (await caches.keys()).length > 0);
    await page.waitForTimeout(1500);
  } finally {
    await server.close();
  }
  // Chromium can also cut the network of the browser itself; the offline
  // emulation of WebKit fails on a reload with an internal error.
  if (browserName === 'chromium') await context.setOffline(true);

  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.goto(`${server.url}/#chords`);
  await expect(page.getByTestId('chord-card').first()).toBeVisible();
  await page.goto(`${server.url}/#adapt`);
  await page.getByTestId('demo-melody').click();
  await expect(page.getByTestId('report')).toBeVisible();
  await page.locator('[data-testid=score-adapted] .mk-finger').first().waitFor();
  if (browserName === 'chromium') await context.setOffline(false);
});

test('8. the whole journey works with the keyboard alone and axe finds no serious defect', async ({ page }) => {
  await page.goto('/');
  // First launch with the keyboard: make finger 2 unavailable, then finish.
  expect(await tabTo(page, '[data-testid=finger-2]')).toBe(true);
  await page.keyboard.press('Space');
  await expect(page.getByTestId('finger-2')).toHaveAttribute('aria-pressed', 'true');
  expect(await tabTo(page, '[data-testid=onboarding-next]')).toBe(true);
  await page.keyboard.press('Enter');
  expect(await tabTo(page, '[data-testid=onboarding-next]')).toBe(true);
  await page.keyboard.press('Enter');
  expect(await tabTo(page, '[data-testid=onboarding-finish]')).toBe(true);
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('onboarding')).toHaveCount(0);

  // Adapt a demo with the keyboard.
  expect(await tabTo(page, '[data-testid=demo-melody]')).toBe(true);
  await page.keyboard.press('Enter');
  await page.getByTestId('report').waitFor();
  expect(await tabTo(page, '[data-testid=player-toggle]')).toBe(true);
  expect(await tabTo(page, '[data-testid=export-txt]')).toBe(true);

  // Reach every tab with the keyboard and analyse it.
  for (const tab of TABS) {
    expect(await tabTo(page, `a[href="#${tab}"]`, 200)).toBe(true);
    await page.keyboard.press('Enter');
    await expect(page.locator(`a[href="#${tab}"]`)).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    if (tab === 'chords') await page.getByTestId('chord-card').first().waitFor();
    const results = await new AxeBuilder({ page }).analyze();
    const serious = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    expect(serious.map((v) => `${tab}: ${v.id} (${v.nodes.length})`)).toEqual([]);
  }
});

test('9. French and English on every screen', async ({ page }) => {
  await seedProfile(page);
  const titles: Record<string, string[]> = { fr: [], en: [] };
  for (const [lang, option] of [['en', 'English'], ['fr', 'Français']] as const) {
    await page.goto('/#settings');
    await page.getByTestId('settings-language').getByRole('radio', { name: option }).check({ force: true });
    await expect(page.locator('html')).toHaveAttribute('lang', lang);
    for (const tab of TABS) {
      await page.goto(`/#${tab}`);
      const heading = page.getByRole('heading', { level: 1 });
      await expect(heading).toBeVisible();
      titles[lang].push((await heading.textContent()) ?? '');
    }
  }
  expect(titles.en).toEqual(['Adapt', 'Tuner', 'Chords', 'Settings']);
  expect(titles.fr).toEqual(['Adapter', 'Accordeur', 'Accords', 'Réglages']);
});

for (const viewport of [
  { width: 390, height: 844 },
  { width: 1280, height: 800 },
]) {
  test(`10. no horizontal scroll bar at ${viewport.width} x ${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await seedProfile(page);
    for (const tab of TABS) {
      await page.goto(`/#${tab}`);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      if (tab === 'chords') await page.getByTestId('chord-card').first().waitFor();
      expect(await horizontalOverflow(page), tab).toBeLessThanOrEqual(0);
    }
    await openDemo(page, 'barre-chords');
    expect(await horizontalOverflow(page), 'adapt with a piece').toBeLessThanOrEqual(0);
  });
}
