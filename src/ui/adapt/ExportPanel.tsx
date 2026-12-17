// Export buttons (4.2, point 6 and section 6.5).

import { useState } from 'react';
import type { AsciiExportLabels } from '../../formats/ascii-export';
import { useI18n } from '../../i18n';
import type { MessageKey } from '../../i18n';
import { Banner } from '../components/Banner';
import { Icon } from '../components/Icon';
import { buildExport, canShare, download, share } from './exports';
import type { ExportKind } from './exports';
import { useAdapt } from './store';

const KINDS: Array<{ kind: ExportKind; key: MessageKey }> = [
  { kind: 'gp', key: 'adapt.export.gp' },
  { kind: 'atex', key: 'adapt.export.atex' },
  { kind: 'midi', key: 'adapt.export.midi' },
  { kind: 'txt', key: 'adapt.export.txt' },
];

/**
 * Prints the page. The score is first laid out in lines for the width of a
 * sheet, whatever the screen shows, then comes back to its screen layout.
 */
async function printPage(): Promise<void> {
  const { setPrinting } = useAdapt.getState();
  setPrinting(true);
  const deadline = performance.now() + 8000;
  await new Promise<void>((resolve) => {
    const check = (): void => {
      const frames = [...document.querySelectorAll<HTMLElement>('.score-frame')];
      const ready = frames.every((frame) => frame.dataset.phase === 'done' && frame.dataset.printing === 'true');
      if (ready || performance.now() > deadline) resolve();
      else window.setTimeout(check, 50);
    };
    window.setTimeout(check, 50);
  });
  let over = false;
  const restore = (): void => {
    if (over) return;
    over = true;
    window.removeEventListener('afterprint', restore);
    setPrinting(false);
  };
  window.addEventListener('afterprint', restore);
  const started = performance.now();
  window.print();
  // Where the print dialog holds the page, it is closed by now; elsewhere `afterprint` tells it.
  if (performance.now() - started > 500) restore();
  else window.setTimeout(restore, 30000);
}

export function ExportPanel({ disabled }: { disabled: boolean }) {
  const { t } = useI18n();
  const [failed, setFailed] = useState(false);
  const labels: AsciiExportLabels = {
    fingers: t('adapt.ascii.fingers'),
    changed: t('adapt.ascii.changed'),
    fingerLegend: t('adapt.ascii.fingerLegend'),
    noRhythm: t('adapt.ascii.noRhythm'),
    tuning: t('adapt.ascii.tuning'),
    capo: t('adapt.ascii.capo'),
  };
  const run = (kind: ExportKind, viaShare: boolean): void => {
    setFailed(false);
    try {
      const file = buildExport(kind, labels);
      if (viaShare) {
        share(file).catch((error: unknown) => {
          // Closing the share sheet is not an error.
          if (!(error instanceof DOMException && error.name === 'AbortError')) setFailed(true);
        });
      } else {
        download(file);
      }
    } catch {
      setFailed(true);
    }
  };
  return (
    <section className="card stack no-print" aria-labelledby="export-title">
      <h2 id="export-title">{t('adapt.export.title')}</h2>
      <div className="row export-row">
        {KINDS.map(({ kind, key }) => (
          <button key={kind} type="button" className="btn" disabled={disabled} onClick={() => run(kind, false)} data-testid={`export-${kind}`}>
            <Icon name="download" />
            {t(key)}
          </button>
        ))}
        <button type="button" className="btn" disabled={disabled} onClick={() => void printPage()} data-testid="export-print">
          <Icon name="print" />
          {t('adapt.export.print')}
        </button>
        {canShare() ? (
          <button type="button" className="btn" disabled={disabled} onClick={() => run('gp', true)}>
            <Icon name="share" />
            {t('adapt.export.share')}
          </button>
        ) : null}
      </div>
      {failed ? (
        <Banner tone="danger" live>
          {t('adapt.export.failed')}
        </Banner>
      ) : null}
    </section>
  );
}
