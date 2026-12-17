// English texts. The type guarantees that every French key has an English text.

import type { fr } from './fr';
import { adaptEn } from './sections/adapt';
import { chordsEn } from './sections/chords';
import { commonEn } from './sections/common';
import { onboardingEn } from './sections/onboarding';
import { settingsEn } from './sections/settings';
import { tunerEn } from './sections/tuner';

export const en: Record<keyof typeof fr, string> = {
  ...commonEn,
  ...adaptEn,
  ...tunerEn,
  ...chordsEn,
  ...settingsEn,
  ...onboardingEn,
};
