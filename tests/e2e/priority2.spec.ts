// Journeys of the priority 2 features (docs/SPEC.md sections 4.2, 6.1 and 6.3).
import { expect, test } from '@playwright/test';
import { openDemo, seedProfile } from './helpers';

test('a touched note lists its other placements, and the chosen one is locked', async ({ page }) => {
  await seedProfile(page);
  await openDemo(page, 'melody');
  const panel = page.getByTestId('placement');
  await expect(panel.getByTestId('placement-count')).toHaveText('Aucun placement verrouillé.');

  // Fourth note of the melody: D on string 2, fret 3.
  await page.locator('[data-testid=score-adapted] .mk-hit').nth(3).click();
  const options = panel.getByTestId('placement-option');
  await expect(options).toHaveCount(5);
  await expect(panel.getByLabel('Corde 2, case 3 (actuel, d’origine)')).toBeChecked();

  await panel.getByLabel('Corde 3, case 7').check();
  await panel.getByTestId('placement-lock').click();
  await expect(panel.getByTestId('placement-count')).toHaveText('Placements verrouillés : 1.');
  await expect(page.getByTestId('scores')).toHaveAttribute('data-computing', 'false');
  await expect(panel.getByLabel('Corde 3, case 7 (actuel)')).toBeChecked();
  await expect(page.locator('[data-testid=score-adapted] .mk-locked-body')).toHaveCount(1);
  await expect(page.getByTestId('count-unplayable')).toHaveText('0');

  await panel.getByTestId('placement-unlock').click();
  await expect(panel.getByTestId('placement-count')).toHaveText('Aucun placement verrouillé.');
  await expect(panel.getByLabel('Corde 2, case 3 (actuel, d’origine)')).toBeChecked();
});

test('an imported file comes back from the list of recent files with its level and its locks', async ({ page }) => {
  await seedProfile(page);
  await page.goto('/#adapt');
  await expect(page.getByTestId('recent')).toHaveCount(0);
  const tex = await (await page.request.get('/demos/barre-chords.atex')).text();
  await page.getByTestId('import-file').setInputFiles({ name: 'mon morceau.atex', mimeType: 'text/plain', buffer: Buffer.from(tex) });
  await page.getByTestId('report').waitFor();
  await page.getByRole('radio', { name: 'Mêmes notes' }).check({ force: true });
  await expect(page.getByTestId('scores')).toHaveAttribute('data-computing', 'false');

  // Lock another placement for the first note.
  await page.locator('[data-testid=score-adapted] .mk-hit').first().click();
  const panel = page.getByTestId('placement');
  await panel.getByTestId('placement-option').nth(1).check();
  await panel.getByTestId('placement-lock').click();
  await expect(panel.getByTestId('placement-count')).toHaveText('Placements verrouillés : 1.');
  await expect(page.getByTestId('scores')).toHaveAttribute('data-computing', 'false');

  await page.reload();
  const recent = page.getByTestId('recent-open');
  await expect(recent).toHaveCount(1);
  await expect(recent).toContainText('mon morceau.atex');
  await expect(recent).toContainText('Mêmes notes');
  await recent.click();
  await page.getByTestId('report').waitFor();
  await expect(page.getByRole('radio', { name: 'Mêmes notes' })).toBeChecked();
  await expect(page.getByTestId('placement-count')).toHaveText('Placements verrouillés : 1.');

  await page.getByTestId('piece-close').click();
  await page.getByTestId('recent-remove').click();
  await expect(page.getByTestId('recent')).toHaveCount(0);
});

test('a MIDI file is imported: the guitar track is chosen and its placements are computed', async ({ page }) => {
  await seedProfile(page);
  await page.goto('/#adapt');
  await page.getByTestId('import-file').setInputFiles('tests/fixtures/three-tracks.mid');
  await page.getByTestId('report').waitFor();
  await page.locator('[data-testid=score-adapted] .mk-finger').first().waitFor();
  await expect(page.getByTestId('piece-title')).toHaveText('three-tracks');
  await expect(page.getByText('Fichier MIDI')).toBeVisible();

  // Three tracks without tablature; the guitar one (the second) is chosen first.
  const tracks = page.getByLabel('Piste', { exact: true });
  await expect(tracks.locator('option')).toHaveCount(3);
  await expect(tracks).toHaveValue('1');
  // A file without strings and frets cannot be adapted with fingerings only (6.1).
  await expect(page.getByRole('radio', { name: 'Doigtés seulement' })).toBeDisabled();
  await expect(page.getByTestId('count-unplayable')).toHaveText('0');
  await expect(page.locator('[data-testid=score-adapted] .mk-finger', { hasText: '2' })).toHaveCount(0);

  // The bass track is placed on a bass.
  await tracks.selectOption('2');
  await expect(page.getByTestId('scores')).toHaveAttribute('data-computing', 'false');
  await expect(page.getByTestId('count-unplayable')).toHaveText('0');
});

test('the text above a system of a pasted tablature is shown as an annotation', async ({ page }) => {
  await seedProfile(page);
  await page.goto('/#adapt');
  const text = ['[Refrain]', 'e|-----0---3---|', 'B|---1-----0---|', 'G|-0-------0---|', 'D|---------0---|', 'A|---------2---|', 'E|---------3---|'].join('\n');
  await page.getByTestId('import-paste').fill(text);
  await page.getByTestId('import-paste-read').click();
  await page.getByTestId('report').waitFor();
  await expect(page.locator('[data-testid=score-adapted] .score-host')).toContainText('[Refrain]');
});
