import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join, normalize, resolve } from 'node:path';
import type { Page } from '@playwright/test';

/** Reference profile of the specification: fretting hand left, middle finger unavailable. */
export async function seedProfile(page: Page, language: 'fr' | 'en' = 'fr'): Promise<void> {
  await page.addInitScript((lang) => {
    if (localStorage.getItem('adaptab.profile.v1')) return;
    localStorage.setItem(
      'adaptab.profile.v1',
      JSON.stringify({
        profile: { frettingHand: 'left', unavailable: [2], thumbOver: false, handSize: 'M' },
        defaultInstrument: 'guitar6',
        onboarded: true,
      }),
    );
    localStorage.setItem('adaptab.settings.v1', JSON.stringify({ language: lang }));
  }, language);
}

/** Opens a demo piece and waits for the adaptation report and the rendered score. */
export async function openDemo(page: Page, id: 'melody' | 'open-chords' | 'barre-chords'): Promise<void> {
  await page.goto('/#adapt');
  // A piece opened earlier stays open across tabs: close it first.
  const close = page.getByTestId('piece-close');
  if (await close.isVisible()) await close.click();
  await page.getByTestId(`demo-${id}`).click();
  await page.getByTestId('report').waitFor();
  await page.locator('[data-testid=score-adapted] .mk-finger').first().waitFor();
}

/**
 * Presses Tab until the focused element matches, and returns false when it never does.
 * The target must be on screen first: nobody tabs towards a control that is not drawn yet.
 */
export async function tabTo(page: Page, selector: string, max = 80): Promise<boolean> {
  await page.locator(selector).first().waitFor({ state: 'visible' });
  for (let i = 0; i < max; i++) {
    const found = await page.evaluate((sel) => document.activeElement?.matches(sel) ?? false, selector);
    if (found) return true;
    await page.keyboard.press('Tab');
  }
  return page.evaluate((sel) => document.activeElement?.matches(sel) ?? false, selector);
}

export async function horizontalOverflow(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}

export const TAB_TEXT = `e|-----0---3---|-0--------10-12-|
B|---1-----0---|-1--------------|
G|-0-------0---|-0---7h9p7------|
D|---------0---|-2--------------|
A|---------2---|-3--5/7---------|
E|---------3---|------------8---|
`;

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.txt': 'text/plain; charset=utf-8',
  '.atex': 'text/plain; charset=utf-8',
};

/**
 * Serves the built application (`dist/`) on a free port. `close` stops the
 * server and cuts its connections: after it, nothing answers at that address.
 */
export async function serveDist(): Promise<{ url: string; close: () => Promise<void> }> {
  const root = resolve('dist');
  const server = createServer((request, response) => {
    const path = decodeURIComponent((request.url ?? '/').split('?')[0]);
    const file = join(root, normalize(path === '/' ? '/index.html' : path));
    if (!file.startsWith(root)) {
      response.writeHead(403).end();
      return;
    }
    readFile(file).then(
      (data) => {
        response.writeHead(200, { 'Content-Type': MIME[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache' });
        response.end(data);
      },
      () => response.writeHead(404).end(),
    );
  });
  await new Promise<void>((done) => server.listen(0, 'localhost', done));
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://localhost:${port}`,
    close: () =>
      new Promise<void>((done) => {
        server.close(() => done());
        server.closeAllConnections();
      }),
  };
}
