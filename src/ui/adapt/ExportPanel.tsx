// Export buttons (4.2, point 6 and section 6.5).

import { useState } from 'react';
import type { AsciiExportLabels } from '../../formats/ascii-export';
import { useI18n } from '../../i18n';
import type { MessageKey } from '../../i18n';
import { Banner } from '../components/Banner';
import { Icon } from '../components/Icon';
import { buildExport, canShare, download, share } from './exports';
import type { ExportKind } from './exports';

const KINDS: Array<{ kind: ExportKind; key: MessageKey }> = [
  { kind: 'gp', key: 'adapt.export.gp' },
  { kind: 'atex', key: 'adapt.export.atex' },
  { kind: 'midi', key: 'adapt.export.midi' },
  { kind: 'txt', key: 'adapt.export.txt' },
];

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
        <button type="button" className="btn" disabled={disabled} onClick={() => window.print()} data-testid="export-print">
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
