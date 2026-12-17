// Writes tests/fixtures/three-tracks.mid, the MIDI file of the import journey:
// a piano, a guitar and a bass, two bars at 100 quarter notes per minute.
// The file is produced by the MIDI generator of alphaTab from the alphaTex below.
import { writeFileSync } from 'node:fs';
import * as alphaTab from '@coderline/alphatab';

const tex = [
  '\\tempo 100',
  '\\track "Piano"', '\\instrument 0', '\\staff {score}', '\\tuning piano', '\\ts (4 4)', 'C4.4 E4.4 G4.4 C5.4 | (C4 E4 G4).2 r.2',
  '\\track "Guitar"', '\\instrument 25', '\\staff {tabs}', '\\tuning (E4 B3 G3 D3 A2 E2)',
  '(0.1 1.2 0.3 2.4 3.5).4 3.5.8 2.4.8 (1.1 1.2 2.3 3.4 3.5 1.6).2 | 0.3.8 2.3.8 0.2.8 1.2.8 3.2.4 1.1.4',
  '\\track "Bass"', '\\instrument 33', '\\staff {tabs}', '\\tuning (G2 D2 A1 E1)', '3.3.2 1.4.2 | 3.3.1',
].join('\n');

const settings = new alphaTab.Settings();
const score = alphaTab.importer.ScoreLoader.loadAlphaTex(tex, settings);
const file = new alphaTab.midi.MidiFile();
new alphaTab.midi.MidiFileGenerator(score, settings, new alphaTab.midi.AlphaSynthMidiFileHandler(file, true)).generate();
const out = new URL('../tests/fixtures/three-tracks.mid', import.meta.url);
writeFileSync(out, file.toBinary());
console.log(`Wrote ${out.pathname}`);
