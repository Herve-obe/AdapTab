// Import: drag and drop, file picker, pasted text, demo pieces (4.2, point 1).

import { useRef, useState } from 'react';
import type { DragEvent } from 'react';
import { ACCEPTED_EXTENSIONS } from '../../formats/detect';
import { useI18n } from '../../i18n';
import type { MessageKey } from '../../i18n';
import { Icon } from '../components/Icon';
import { RecentFiles } from './RecentFiles';
import { useAdapt } from './store';

const DEMOS: Array<{ id: string; key: MessageKey }> = [
  { id: 'melody', key: 'adapt.demo.melody' },
  { id: 'open-chords', key: 'adapt.demo.open-chords' },
  { id: 'barre-chords', key: 'adapt.demo.barre-chords' },
];

export function ImportPanel() {
  const { t } = useI18n();
  const openFile = useAdapt((s) => s.openFile);
  const openText = useAdapt((s) => s.openText);
  const openDemo = useAdapt((s) => s.openDemo);
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [text, setText] = useState('');

  const onDrop = (event: DragEvent<HTMLDivElement>): void => {
    event.preventDefault();
    setOver(false);
    const file = event.dataTransfer.files[0];
    if (file) void openFile(file);
  };

  return (
    <div className="stack">
      <section className="card stack" aria-labelledby="import-title">
        <h2 id="import-title">{t('adapt.import.title')}</h2>
        <div
          className={`dropzone${over ? ' dropzone-over' : ''}`}
          onDragOver={(e) => {
            e.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={onDrop}
        >
          <Icon name="upload" />
          <p>{t('adapt.import.drop')}</p>
          <button type="button" className="btn btn-primary" onClick={() => input.current?.click()} data-testid="import-choose">
            <Icon name="file" />
            {t('adapt.import.choose')}
          </button>
          <p className="muted small">{t('adapt.import.formats')}</p>
          <input
            ref={input}
            type="file"
            className="visually-hidden"
            tabIndex={-1}
            aria-hidden="true"
            accept={ACCEPTED_EXTENSIONS.join(',')}
            data-testid="import-file"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) void openFile(file);
            }}
          />
        </div>
        <div className="field">
          <label className="field-label" htmlFor="import-paste">
            {t('adapt.import.paste.label')}
          </label>
          <textarea
            id="import-paste"
            className="textarea mono"
            rows={7}
            spellCheck={false}
            wrap="off"
            value={text}
            onChange={(e) => setText(e.target.value)}
            data-testid="import-paste"
          />
        </div>
        <div className="row">
          <button
            type="button"
            className="btn"
            disabled={text.trim().length === 0}
            onClick={() => void openText(text, `${t('adapt.import.pasted')}.txt`)}
            data-testid="import-paste-read"
          >
            <Icon name="paste" />
            {t('adapt.import.paste.action')}
          </button>
        </div>
      </section>
      <RecentFiles />
      <section className="card stack" aria-labelledby="demo-title">
        <h2 id="demo-title">{t('adapt.demo.title')}</h2>
        <div className="row demo-list">
          {DEMOS.map((demo) => (
            <button key={demo.id} type="button" className="btn" onClick={() => void openDemo(demo.id, t(demo.key))} data-testid={`demo-${demo.id}`}>
              {t(demo.key)}
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
