// French texts. Each area keeps its French and English texts side by side in
// `sections/`, so that every visible text exists in both languages from the start.

import { adaptFr } from './sections/adapt';
import { chordsFr } from './sections/chords';
import { commonFr } from './sections/common';
import { onboardingFr } from './sections/onboarding';
import { settingsFr } from './sections/settings';
import { tunerFr } from './sections/tuner';

export const fr = {
  ...commonFr,
  ...adaptFr,
  ...tunerFr,
  ...chordsFr,
  ...settingsFr,
  ...onboardingFr,
} as const;
