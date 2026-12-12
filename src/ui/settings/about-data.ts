// Data of the About page: version, component licences (docs/SPEC.md section 13.2)
// and sources of the specification (section 14). Addresses and licence identifiers
// are the same in every language; every other text goes through i18n.

import type { MessageKey } from '../../i18n';

/** Version shown in the About page. Keep in step with `package.json`. */
export const APP_VERSION = '1.0.0';

export const CODE_LICENCE = 'GPL-3.0-or-later';

export interface ComponentLicence {
  name: MessageKey;
  role: MessageKey;
  licence: string;
}

export const COMPONENTS: ComponentLicence[] = [
  { name: 'settings.about.component.alphatab', role: 'settings.about.component.alphatab.role', licence: 'MPL-2.0' },
  {
    name: 'settings.about.component.alphatabFonts',
    role: 'settings.about.component.alphatabFonts.role',
    licence: 'SIL Open Font License',
  },
  {
    name: 'settings.about.component.soundfont',
    role: 'settings.about.component.soundfont.role',
    licence: 'Apache 2.0',
  },
  { name: 'settings.about.component.pitchy', role: 'settings.about.component.pitchy.role', licence: 'MIT' },
  {
    name: 'settings.about.component.fonts',
    role: 'settings.about.component.fonts.role',
    licence: 'SIL Open Font License',
  },
  { name: 'settings.about.component.react', role: 'settings.about.component.react.role', licence: 'MIT' },
  { name: 'settings.about.component.zustand', role: 'settings.about.component.zustand.role', licence: 'MIT' },
  { name: 'settings.about.component.vite', role: 'settings.about.component.vite.role', licence: 'MIT' },
  { name: 'settings.about.component.pwa', role: 'settings.about.component.pwa.role', licence: 'MIT' },
];

export interface SourceLink {
  title: MessageKey;
  url: string;
}

export interface Source {
  subject: MessageKey;
  by: MessageKey;
  links: SourceLink[];
}

export const SOURCES: Source[] = [
  {
    subject: 'settings.about.source.djangoChords.subject',
    by: 'settings.about.source.djangoChords.by',
    links: [
      {
        title: 'settings.about.source.djangoChords.title',
        url: 'https://www.premierguitar.com/lessons/acoustic-lessons/django-gypsy-jazz-chords?rebelltitem=5',
      },
    ],
  },
  {
    subject: 'settings.about.source.djangoStudy.subject',
    by: 'settings.about.source.djangoStudy.by',
    links: [{ title: 'settings.about.source.djangoStudy.title', url: 'https://www.pubmed.gov/24570018/' }],
  },
  {
    subject: 'settings.about.source.iommi.subject',
    by: 'settings.about.source.iommi.by',
    links: [{ title: 'settings.about.source.iommi.title', url: 'https://en.wikipedia.org/wiki/Tony_Iommi' }],
  },
  {
    subject: 'settings.about.source.testimonies.subject',
    by: 'settings.about.source.testimonies.by',
    links: [
      {
        title: 'settings.about.source.testimonies.title',
        url: 'https://www.thegearpage.net/board/index.php?threads/playing-guitar-with-a-missing-finger-digit.1811759/',
      },
    ],
  },
  {
    subject: 'settings.about.source.tendon.subject',
    by: 'settings.about.source.tendon.by',
    links: [
      {
        title: 'settings.about.source.tendon.title',
        url: 'https://www.acousticguitarforum.com/forums/showthread.php?t=245483',
      },
    ],
  },
  {
    subject: 'settings.about.source.injuries.subject',
    by: 'settings.about.source.injuries.by',
    links: [
      {
        title: 'settings.about.source.injuries.title',
        url: 'https://guitarwiz.app/articles/playing-guitar-with-hand-injuries/',
      },
    ],
  },
  {
    subject: 'settings.about.source.fingering.subject',
    by: 'settings.about.source.fingering.by',
    links: [
      {
        title: 'settings.about.source.fingering.title',
        url: 'https://www.csc.kth.se/utbildning/kth/kurser/DD143X/dkand13/Group7Anders/final/Vladimir.Grozman.Christopher.Norman.report.pdf',
      },
    ],
  },
  {
    subject: 'settings.about.source.history.subject',
    by: 'settings.about.source.history.by',
    links: [{ title: 'settings.about.source.history.title', url: 'https://arxiv.org/html/2408.05024' }],
  },
  {
    subject: 'settings.about.source.alphatabRepo.subject',
    by: 'settings.about.source.alphatabRepo.by',
    links: [{ title: 'settings.about.source.alphatabRepo.title', url: 'https://www.github.com/CoderLine/alphaTab' }],
  },
  {
    subject: 'settings.about.source.alphatabIntro.subject',
    by: 'settings.about.source.alphatabIntro.by',
    links: [{ title: 'settings.about.source.alphatabIntro.title', url: 'https://alphatab.net/docs/introduction' }],
  },
  {
    subject: 'settings.about.source.alphatabExport.subject',
    by: 'settings.about.source.alphatabExport.by',
    links: [{ title: 'settings.about.source.alphatabExport.title', url: 'https://alphatab.net/docs/guides/exporter' }],
  },
  {
    subject: 'settings.about.source.alphatabNote.subject',
    by: 'settings.about.source.alphatabNote.by',
    links: [
      {
        title: 'settings.about.source.alphatabNote.title',
        url: 'https://www.alphatab.net/docs/reference/types/model/note',
      },
    ],
  },
  {
    subject: 'settings.about.source.pitchy.subject',
    by: 'settings.about.source.pitchy.by',
    links: [{ title: 'settings.about.source.pitchy.title', url: 'https://github.com/ianprime0509/pitchy' }],
  },
  {
    subject: 'settings.about.source.fft.subject',
    by: 'settings.about.source.fft.by',
    links: [
      {
        title: 'settings.about.source.fft.title',
        url: 'https://dev.to/sendotltd/why-your-web-audio-tuner-sucks-at-low-notes-and-what-to-use-instead-of-fft-391h',
      },
    ],
  },
  {
    subject: 'settings.about.source.tauri.subject',
    by: 'settings.about.source.tauri.by',
    links: [
      { title: 'settings.about.source.tauri.title', url: 'https://en.wikipedia.org/wiki/Tauri_(software_framework)' },
    ],
  },
  {
    subject: 'settings.about.source.tauriMic.subject',
    by: 'settings.about.source.tauriMic.by',
    links: [
      { title: 'settings.about.source.tauriMic.title', url: 'https://github.com/orgs/tauri-apps/discussions/12732' },
    ],
  },
  {
    subject: 'settings.about.source.iosPwa.subject',
    by: 'settings.about.source.iosPwa.by',
    links: [{ title: 'settings.about.source.iosPwa.title', url: 'https://firt.dev/notes/pwa-ios/' }],
  },
  {
    subject: 'settings.about.source.gpImport.subject',
    by: 'settings.about.source.gpImport.by',
    links: [
      {
        title: 'settings.about.source.gpImport.title',
        url: 'https://www.guitar-pro.com/docs/gp8/import-export/import/import-musicxml-powertab-tabledit',
      },
    ],
  },
  {
    subject: 'settings.about.source.apple.subject',
    by: 'settings.about.source.apple.by',
    links: [
      {
        title: 'settings.about.source.apple.title',
        url: 'https://developer.apple.com/programs/whats-included/?product=WM',
      },
      { title: 'settings.about.source.apple.title2', url: 'https://developer.apple.com/support/fee-waiver' },
    ],
  },
  {
    subject: 'settings.about.source.googlePlay.subject',
    by: 'settings.about.source.googlePlay.by',
    links: [
      {
        title: 'settings.about.source.googlePlay.title',
        url: 'https://www.choicely.com/tutorials/how-much-does-it-cost-to-publish-an-app',
      },
    ],
  },
];
