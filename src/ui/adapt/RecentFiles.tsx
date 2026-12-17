// Recent files kept on the device (docs/SPEC.md section 4.2, priority 2): the
// original is stored with its level and its locked placements, and the adapted
// version is computed again when the file is opened from this list.

import { useEffect } from 'react';
import type { AdaptLevel } from '../../engine/types';
import { useI18n } from '../../i18n';
import type { MessageKey } from '../../i18n';
import { useLibrary } from '../../state/library';
import { Icon } from '../components/Icon';
import { useAdapt } from './store';

const LEVEL_LABEL: Record<AdaptLevel, MessageKey> = {
  fingeringOnly: 'adapt.level.fingeringOnly',
  sameNotes: 'adapt.level.sameNotes',
  playableFirst: 'adapt.level.playableFirst',
};

export function RecentFiles() {
  const { t, lang } = useI18n();
  const entries = useLibrary((s) => s.entries);
  const refresh = useLibrary((s) => s.refresh);
  const remove = useLibrary((s) => s.remove);
  const openRecent = useAdapt((s) => s.openRecent);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  if (entries.length === 0) return null;
  const date = new Intl.DateTimeFormat(lang, { dateStyle: 'medium', timeStyle: 'short' });

  return (
    <section className="card stack" aria-labelledby="recent-title" data-testid="recent">
      <h2 id="recent-title">{t('adapt.recent.title')}</h2>
      <p className="muted small">{t('adapt.recent.intro')}</p>
      <ul className="recent-list">
        {entries.map((entry) => {
          const locks = Object.keys(entry.locks ?? {}).length;
          return (
            <li key={entry.id} className="recent-item">
              <button type="button" className="recent-open" onClick={() => void openRecent(entry.id)} data-testid="recent-open">
                <Icon name="file" />
                <span className="recent-text">
                  <span className="recent-name">{entry.name}</span>
                  <span className="muted small">
                    {date.format(entry.date)} · {t(LEVEL_LABEL[entry.level])}
                    {locks > 0 ? ` · ${t('adapt.place.count', { count: locks })}` : ''}
                  </span>
                </span>
              </button>
              <button
                type="button"
                className="btn btn-icon btn-quiet"
                aria-label={t('adapt.recent.remove', { name: entry.name })}
                onClick={() => void remove(entry.id)}
                data-testid="recent-remove"
              >
                <Icon name="trash" />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
