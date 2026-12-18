// Reading the adapted tablature on a phone: no mark over another, the full
// screen view, the size and the print layout (docs/SPEC.md sections 4.2, 9.4
// and 10.4).
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { horizontalOverflow, openDemo, seedProfile } from './helpers';

const PHONE = { width: 390, height: 844 };
const LANDSCAPE = { width: 844, height: 390 };

/** Opens the dense fixture: sixteenth notes, two digit frets, six note chords. */
async function openDense(page: Page): Promise<Locator> {
  await page.goto('/#adapt');
  await page.getByTestId('import-file').setInputFiles('tests/fixtures/dense.atex');
  await page.getByTestId('report').waitFor();
  const score = page.getByTestId('score-adapted');
  await expect(score).toHaveAttribute('data-phase', 'done');
  return score;
}

/**
 * Number of pairs of finger numbers drawn over one another. The box of a text
 * is its whole line: the ink of a digit is about 0.6 by 0.73 of its font size.
 */
async function fingerCollisions(score: Locator): Promise<number> {
  return score.evaluate((frame) => {
    const digits = [...frame.querySelectorAll('.mk-finger')].map((node) => {
      const box = node.getBoundingClientRect();
      const size = Number(node.getAttribute('font-size'));
      return { x: box.left + box.width / 2, y: box.top + box.height / 2, w: size * 0.6, h: size * 0.73 };
    });
    let hits = 0;
    for (let i = 0; i < digits.length; i++) {
      for (let j = i + 1; j < digits.length; j++) {
        const a = digits[i];
        const b = digits[j];
        if (Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.y - b.y) < (a.h + b.h) / 2) hits++;
      }
    }
    return hits;
  });
}

test('on a phone, a dense piece keeps its numbers and its marks apart', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await seedProfile(page);
  const score = await openDense(page);

  // Its bars do not fit the width: the tablature goes on one line that scrolls inside its frame.
  await expect(score).toHaveAttribute('data-ribbon', 'true');
  await expect(page.getByTestId('ribbon-note')).toBeVisible();
  expect(await score.locator('.mk-finger').count()).toBeGreaterThan(50);
  expect(await fingerCollisions(score)).toBe(0);
  expect(Number(await score.getAttribute('data-fit'))).toBeGreaterThanOrEqual(0.8);
  expect(await score.evaluate((frame) => frame.scrollWidth > frame.clientWidth)).toBe(true);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);

  // Turned to landscape, the bars fit: back to lines, with room for every mark.
  await page.setViewportSize(LANDSCAPE);
  await expect(score).toHaveAttribute('data-ribbon', 'false');
  await expect(score).toHaveAttribute('data-phase', 'done');
  await expect(page.getByTestId('ribbon-note')).toHaveCount(0);
  expect(await fingerCollisions(score)).toBe(0);
  expect(Number(await score.getAttribute('data-fit'))).toBeGreaterThanOrEqual(0.8);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
});

test('on a phone, a simple piece stays in lines at its full size', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await seedProfile(page);
  await openDemo(page, 'open-chords');
  const score = page.getByTestId('score-adapted');
  await expect(score).toHaveAttribute('data-phase', 'done');
  await expect(score).toHaveAttribute('data-ribbon', 'false');
  await expect(score).toHaveAttribute('data-scale', '1.00');
  expect(Number(await score.getAttribute('data-fit'))).toBeGreaterThanOrEqual(0.97);
  expect(await fingerCollisions(score)).toBe(0);
});

test('the full screen view shows the tablature alone and gives the page back', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await seedProfile(page);
  await openDemo(page, 'melody');
  const score = page.getByTestId('score-adapted');
  await expect(score).toHaveAttribute('data-phase', 'done');
  const before = await score.evaluate((frame) => frame.clientWidth);

  await page.getByTestId('reading-open').click();
  const view = page.getByRole('dialog', { name: 'Tablature en plein écran' });
  await expect(view).toBeVisible();
  await expect(page.getByTestId('reading-close')).toBeFocused();
  await expect(page.locator('.app-nav')).toBeHidden();
  await expect(page.getByTestId('piece-close')).toBeHidden();
  await expect(page.getByTestId('reading-play')).toBeVisible();
  await expect.poll(() => score.evaluate((frame) => frame.clientWidth)).toBeGreaterThan(before);
  await expect(score.locator('.mk-finger').first()).toBeVisible();
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual([]);

  // Escape closes it and the focus comes back on its button.
  await page.keyboard.press('Escape');
  await expect(view).toHaveCount(0);
  await expect(page.getByTestId('reading-open')).toBeFocused();
  await expect(page.locator('.app-nav')).toBeVisible();

  // The back button of the phone closes it too, and the piece stays open.
  await page.getByTestId('reading-open').click();
  await expect(view).toBeVisible();
  await page.goBack();
  await expect(view).toHaveCount(0);
  await expect(page.getByTestId('piece-title')).toBeVisible();
  await expect(page).toHaveURL(/#adapt$/);
});

test('the size of the tablature is chosen, then given back to the automatic fit', async ({ page }) => {
  await seedProfile(page);
  await openDemo(page, 'melody');
  const score = page.getByTestId('score-adapted');
  await expect(score).toHaveAttribute('data-scale', '1.00');
  await expect(page.getByTestId('zoom-value')).toHaveText('100 %');
  await expect(page.getByTestId('zoom-auto')).toHaveCount(0);
  const size = (): Promise<number> => score.locator('.mk-finger').first().evaluate((node) => node.getBoundingClientRect().height);
  const normal = await size();

  await page.getByTestId('zoom-in').click();
  await page.getByTestId('zoom-in').click();
  await expect(score).toHaveAttribute('data-scale', '1.20');
  await expect(page.getByTestId('zoom-value')).toHaveText('120 %');
  // The marks grow with the score.
  expect(await size()).toBeGreaterThan(normal * 1.1);

  await page.getByTestId('zoom-auto').click();
  await expect(score).toHaveAttribute('data-scale', '1.00');
  await expect(page.getByTestId('zoom-auto')).toHaveCount(0);
});

test('printing from a phone lays the tablature out in lines for a sheet', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await seedProfile(page);
  // The print dialog is replaced by a probe that notes how the score is laid out.
  await page.addInitScript(() => {
    window.print = () => {
      const frame = document.querySelector<HTMLElement>('[data-testid=score-adapted]');
      const host = frame?.querySelector<HTMLElement>('.score-host');
      document.documentElement.dataset.printed = `${frame?.dataset.ribbon}|${frame?.dataset.printing}|${host?.style.width}`;
    };
  });
  const score = await openDense(page);
  await expect(score).toHaveAttribute('data-ribbon', 'true');

  await page.getByTestId('export-print').click();
  await expect(page.locator('html')).toHaveAttribute('data-printed', 'false|true|680px');

  // Once the print is over, the screen layout comes back.
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  await expect(score).toHaveAttribute('data-printing', 'false');
  await expect(score).toHaveAttribute('data-ribbon', 'true');
});

test('the tablature shown is chosen: original, adapted with its changes, adapted only', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await seedProfile(page);
  await openDemo(page, 'barre-chords');
  const adapted = page.getByTestId('score-adapted');
  const original = page.getByTestId('score-original');
  const shapes = '.mk-refingered, .mk-moved, .mk-octave, .mk-removed, .mk-legatoRemoved, .mk-unplayable';
  const choice = (name: string): Locator => page.getByRole('radio', { name, exact: true });

  // By default the adapted tablature is shown with every change marked, and its legend.
  await expect(choice('Adaptée + changements')).toBeChecked();
  await expect(adapted).toHaveAttribute('data-phase', 'done');
  expect(await adapted.locator(shapes).count()).toBeGreaterThan(0);
  await expect(page.getByTestId('legend').locator('li')).toHaveCount(6);
  // On a phone the two versions together are not offered.
  await expect(choice('Les deux versions')).toHaveCount(0);

  // Adapted only: a bare tablature, no finger number, no change mark, no coloured note.
  await choice('Adaptée seule').check({ force: true });
  await expect(adapted).toHaveAttribute('data-phase', 'done');
  await expect(adapted.locator(shapes)).toHaveCount(0);
  await expect(adapted.locator('.mk-finger')).toHaveCount(0);
  await expect(original).toHaveCount(0);
  await expect(page.getByTestId('legend')).toHaveCount(0);
  // The notes can still be touched to see their other placements.
  expect(await adapted.locator('.mk-hit').count()).toBeGreaterThan(0);

  // Original: the tablature of the file alone, without any mark of the adaptation.
  await choice('Originale').check({ force: true });
  await expect(original).toHaveAttribute('data-phase', 'done');
  await expect(adapted).toHaveCount(0);
  await expect(original.locator(shapes)).toHaveCount(0);
  await expect(page.getByTestId('legend')).toHaveCount(0);

  // The choice is kept for the next piece and the next visit.
  await choice('Adaptée seule').check({ force: true });
  await page.reload();
  // The bare view draws no finger, so the piece is opened without waiting for one.
  await page.getByTestId('demo-melody').click();
  await page.getByTestId('report').waitFor();
  await expect(choice('Adaptée seule')).toBeChecked();
  await expect(page.getByTestId('score-adapted')).toHaveAttribute('data-phase', 'done');
  await expect(page.getByTestId('score-adapted').locator(shapes)).toHaveCount(0);
  await expect(page.getByTestId('score-adapted').locator('.mk-finger')).toHaveCount(0);
});

test('on a wide screen the two versions can be shown together', async ({ page }) => {
  await seedProfile(page);
  await openDemo(page, 'barre-chords');
  await page.getByRole('radio', { name: 'Les deux versions', exact: true }).check({ force: true });
  await expect(page.getByTestId('score-original')).toBeVisible();
  await expect(page.getByTestId('score-adapted')).toBeVisible();
  expect(await page.getByTestId('score-adapted').locator('.mk-refingered, .mk-moved').count()).toBeGreaterThan(0);
});
