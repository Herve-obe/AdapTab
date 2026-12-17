// Lazy access to alphaTab (docs/SPEC.md section 9.2): the library is imported
// at the first opening of the Adapt tab, never before.

import type * as alphaTab from '@coderline/alphatab';
import type { AlphaTabModule } from '../../formats/alphatab-adapter';

let loading: Promise<AlphaTabModule> | null = null;

export function loadAlphaTab(): Promise<AlphaTabModule> {
  if (!loading) {
    loading = import('@coderline/alphatab').catch((error: unknown) => {
      loading = null;
      throw error;
    });
  }
  return loading;
}

/** Address of a static file of the application, whatever the base path. */
export function assetUrl(path: string): string {
  return new URL(path, document.baseURI).href;
}

export const SOUNDFONT_PATH = 'soundfont/sonivox.sf2';

/** Settings used to read and to write the model (no display). */
export function modelSettings(at: AlphaTabModule): alphaTab.Settings {
  return new at.Settings();
}

function cssColour(at: AlphaTabModule, name: string, fallback: string): alphaTab.model.Color {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
  return at.model.Color.fromJson(value) ?? new at.model.Color(0, 0, 0, 255);
}

/** Colours of the score, taken from the theme variables. */
export function applyThemeColours(at: AlphaTabModule, settings: alphaTab.Settings): void {
  const r = settings.display.resources;
  r.mainGlyphColor = cssColour(at, '--text', '#10261f');
  r.secondaryGlyphColor = cssColour(at, '--text-muted', '#5c6b64');
  r.scoreInfoColor = cssColour(at, '--text', '#10261f');
  r.staffLineColor = cssColour(at, '--text-muted', '#8e9b94');
  r.barSeparatorColor = cssColour(at, '--text-muted', '#8e9b94');
  r.barNumberColor = cssColour(at, '--text-muted', '#5c6b64');
}

export type ScoreLayout = 'tab' | 'score' | 'both';

/** Display settings of a score view. */
export function displaySettings(at: AlphaTabModule, layout: ScoreLayout, withPlayer: boolean, rhythmUnknown: boolean): alphaTab.Settings {
  const settings = new at.Settings();
  settings.core.fontDirectory = assetUrl('font/');
  settings.core.includeNoteBounds = true;
  settings.core.enableLazyLoading = false;
  settings.display.staveProfile = staveProfile(at, layout);
  settings.display.stretchForce = 1.15;
  // A text tablature has no rhythm: no stems under the tablature (6.3, point 5).
  if (rhythmUnknown) settings.notation.rhythmMode = at.TabRhythmMode.Hidden;
  // Finger numbers are drawn by the marking layer, in every view.
  settings.notation.elements.set(at.NotationElement.EffectFingering, false);
  settings.notation.elements.set(at.NotationElement.EffectDynamics, false);
  settings.notation.elements.set(at.NotationElement.ScoreTitle, false);
  settings.notation.elements.set(at.NotationElement.ScoreSubTitle, false);
  settings.notation.elements.set(at.NotationElement.ScoreArtist, false);
  settings.notation.elements.set(at.NotationElement.ScoreAlbum, false);
  settings.notation.elements.set(at.NotationElement.ScoreWords, false);
  settings.notation.elements.set(at.NotationElement.ScoreMusic, false);
  settings.notation.elements.set(at.NotationElement.ScoreWordsAndMusic, false);
  settings.notation.elements.set(at.NotationElement.ScoreCopyright, false);
  settings.player.playerMode = withPlayer ? at.PlayerMode.EnabledSynthesizer : at.PlayerMode.Disabled;
  // The sound bank is loaded at the first playback only (section 9.2).
  settings.player.soundFont = null;
  settings.player.enableCursor = withPlayer;
  settings.player.enableElementHighlighting = false;
  settings.player.scrollMode = at.ScrollMode.Off;
  applyThemeColours(at, settings);
  return settings;
}

export function staveProfile(at: AlphaTabModule, layout: ScoreLayout): alphaTab.StaveProfile {
  if (layout === 'tab') return at.StaveProfile.Tab;
  if (layout === 'score') return at.StaveProfile.Score;
  return at.StaveProfile.ScoreTab;
}
