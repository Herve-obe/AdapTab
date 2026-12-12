// Texts of the tuner area, in French and in English (docs/SPEC.md section 7).

export const tunerFr = {
  'tuner.title': 'Accordeur',
  'tuner.intro': 'Micro ou carte son. Rien n’est enregistré ni envoyé.',

  'tuner.start': 'Démarrer',
  'tuner.stop': 'Arrêter',
  'tuner.reference': 'Note de référence : {note}',
  'tuner.reference.unavailable': 'La sortie audio n’est pas disponible sur cet appareil.',

  'tuner.display': 'Mesure',
  'tuner.note.none': 'Aucune note',
  'tuner.target': 'Cible : {hz} Hz',
  'tuner.target.string': 'Corde {n} · cible : {hz} Hz',
  'tuner.state.low': 'trop bas',
  'tuner.state.inTune': 'juste',
  'tuner.state.high': 'trop haut',
  'tuner.advice.low': 'Tendez la corde.',
  'tuner.advice.inTune': 'La corde est accordée.',
  'tuner.advice.high': 'Détendez la corde.',
  'tuner.cents': '{value} cents',
  'tuner.hertz': '{value} Hz',
  'tuner.announce': '{note}, {state}',

  'tuner.gauge.value': 'Cadran : {note}, {cents} cents, {state}',
  'tuner.gauge.empty': 'Cadran de −50 à +50 cents : aucune mesure',

  'tuner.status.idle': 'Appuyez sur Démarrer, puis jouez une corde.',
  'tuner.status.starting': 'Autorisez le micro si le navigateur le demande.',
  'tuner.status.listening': 'Jouez une corde.',
  'tuner.status.none': 'Aucun signal. Jouez une corde près du micro.',
  'tuner.status.weak': 'Signal trop faible. Approchez l’instrument ou montez le gain.',
  'tuner.status.clipping': 'Écrêtage. Baissez le gain ou éloignez l’instrument.',

  'tuner.strings': 'Cordes, de la plus grave à la plus aiguë',
  'tuner.strings.hint': 'Touchez une corde pour l’accorder seule.',
  'tuner.string.label': 'Corde {n}, {note}',

  'tuner.level': 'Niveau d’entrée',
  'tuner.level.value': '{value} dBFS crête',
  'tuner.level.off': 'Accordeur arrêté',
  'tuner.level.none': 'Aucun signal',
  'tuner.level.low': 'Sous la zone conseillée',
  'tuner.level.good': 'Dans la zone conseillée',
  'tuner.level.high': 'Au-dessus de la zone conseillée',
  'tuner.level.clip': 'Écrêtage',
  'tuner.level.zone': 'Zone conseillée, de −18 à −6 dBFS',

  'tuner.settings': 'Réglages de l’accordeur',
  'tuner.instrument': 'Instrument',
  'tuner.tuning': 'Accordage',
  'tuner.mode': 'Mode',
  'tuner.mode.auto': 'Automatique',
  'tuner.mode.string': 'Corde',
  'tuner.mode.chromatic': 'Chromatique',
  'tuner.mode.auto.hint': 'Vise la corde la plus proche dans l’accordage choisi.',
  'tuner.mode.string.hint': 'Vise la corde que vous touchez dans la rangée de cordes.',
  'tuner.mode.chromatic.hint': 'Vise le demi-ton le plus proche.',
  'tuner.a4': 'Diapason (La)',
  'tuner.a4.value': '{value} Hz',
  'tuner.a4.lower': 'Baisser le diapason de 1 Hz',
  'tuner.a4.raise': 'Monter le diapason de 1 Hz',
  'tuner.a4.reset': 'Revenir à 440 Hz',
  'tuner.input': 'Entrée audio',
  'tuner.input.default': 'Entrée par défaut',
  'tuner.input.unnamed': 'Entrée {n}',
  'tuner.input.hint': 'La liste des entrées apparaît après l’autorisation du micro.',
  'tuner.input.fallback': 'L’entrée choisie n’est pas disponible. L’entrée par défaut est utilisée.',
  'tuner.song': 'Accorder comme ce morceau',

  'tuner.error.unsupported':
    'Ce navigateur ne donne pas accès au micro. Ouvrez AdapTab dans un navigateur récent, à une adresse sécurisée (https).',
  'tuner.error.denied.title': 'Le micro n’est pas autorisé.',
  'tuner.error.denied':
    'Pour le rendre, ouvrez les réglages du site depuis la barre d’adresse, autorisez le micro, puis appuyez sur Démarrer. Si rien ne change, vérifiez aussi les réglages de confidentialité de l’appareil.',
  'tuner.error.noDevice': 'Aucune entrée audio n’a été trouvée. Branchez un micro ou une carte son, puis réessayez.',
  'tuner.error.failed':
    'L’entrée audio n’a pas pu démarrer. Fermez les autres applications qui utilisent le micro, puis réessayez.',
  'tuner.error.ended': 'L’entrée audio s’est arrêtée. Rebranchez-la, puis appuyez sur Démarrer.',

  'tuner.help.title': 'Régler le niveau d’entrée',
  'tuner.help.peaks': 'L’indicateur de niveau est gradué en dBFS crête. Visez des crêtes entre −18 et −6 dBFS.',
  'tuner.help.clip': 'À partir de −1 dBFS, le signal écrête et la mesure se dégrade. Baissez le gain.',
  'tuner.help.line': 'Le niveau ligne professionnel nominal est de +4 dBu, soit 1,228 V efficaces.',
  'tuner.help.instrument':
    'Une guitare ou une basse passive délivre un niveau instrument nettement plus faible. Branchez-la sur une entrée instrument à haute impédance, de l’ordre de 1 MΩ.',
  'tuner.help.phone':
    'Avec le micro d’un téléphone, approchez l’instrument à quelques dizaines de centimètres et coupez les autres sources de son.',
} as const;

export const tunerEn: Record<keyof typeof tunerFr, string> = {
  'tuner.title': 'Tuner',
  'tuner.intro': 'Mic or audio interface. Nothing is recorded or sent.',

  'tuner.start': 'Start',
  'tuner.stop': 'Stop',
  'tuner.reference': 'Reference note: {note}',
  'tuner.reference.unavailable': 'Audio output is not available on this device.',

  'tuner.display': 'Measure',
  'tuner.note.none': 'No note',
  'tuner.target': 'Target: {hz} Hz',
  'tuner.target.string': 'String {n} · target: {hz} Hz',
  'tuner.state.low': 'too low',
  'tuner.state.inTune': 'in tune',
  'tuner.state.high': 'too high',
  'tuner.advice.low': 'Tighten the string.',
  'tuner.advice.inTune': 'The string is in tune.',
  'tuner.advice.high': 'Loosen the string.',
  'tuner.cents': '{value} cents',
  'tuner.hertz': '{value} Hz',
  'tuner.announce': '{note}, {state}',

  'tuner.gauge.value': 'Dial: {note}, {cents} cents, {state}',
  'tuner.gauge.empty': 'Dial from −50 to +50 cents: no measure',

  'tuner.status.idle': 'Press Start, then play a string.',
  'tuner.status.starting': 'Allow the microphone if the browser asks.',
  'tuner.status.listening': 'Play a string.',
  'tuner.status.none': 'No signal. Play a string close to the microphone.',
  'tuner.status.weak': 'Signal too weak. Move the instrument closer or raise the gain.',
  'tuner.status.clipping': 'Clipping. Lower the gain or move the instrument away.',

  'tuner.strings': 'Strings, from the lowest to the highest',
  'tuner.strings.hint': 'Touch a string to tune it alone.',
  'tuner.string.label': 'String {n}, {note}',

  'tuner.level': 'Input level',
  'tuner.level.value': '{value} dBFS peak',
  'tuner.level.off': 'Tuner stopped',
  'tuner.level.none': 'No signal',
  'tuner.level.low': 'Below the advised zone',
  'tuner.level.good': 'In the advised zone',
  'tuner.level.high': 'Above the advised zone',
  'tuner.level.clip': 'Clipping',
  'tuner.level.zone': 'Advised zone, from −18 to −6 dBFS',

  'tuner.settings': 'Tuner settings',
  'tuner.instrument': 'Instrument',
  'tuner.tuning': 'Tuning',
  'tuner.mode': 'Mode',
  'tuner.mode.auto': 'Automatic',
  'tuner.mode.string': 'String',
  'tuner.mode.chromatic': 'Chromatic',
  'tuner.mode.auto.hint': 'Aims at the closest string of the chosen tuning.',
  'tuner.mode.string.hint': 'Aims at the string you touch in the row of strings.',
  'tuner.mode.chromatic.hint': 'Aims at the closest semitone.',
  'tuner.a4': 'Concert pitch (A)',
  'tuner.a4.value': '{value} Hz',
  'tuner.a4.lower': 'Lower the concert pitch by 1 Hz',
  'tuner.a4.raise': 'Raise the concert pitch by 1 Hz',
  'tuner.a4.reset': 'Back to 440 Hz',
  'tuner.input': 'Audio input',
  'tuner.input.default': 'Default input',
  'tuner.input.unnamed': 'Input {n}',
  'tuner.input.hint': 'The list of inputs appears once the microphone is allowed.',
  'tuner.input.fallback': 'The chosen input is not available. The default input is used.',
  'tuner.song': 'Tune like this piece',

  'tuner.error.unsupported':
    'This browser gives no access to the microphone. Open AdapTab in a recent browser, at a secure address (https).',
  'tuner.error.denied.title': 'The microphone is not allowed.',
  'tuner.error.denied':
    'To give it back, open the site settings from the address bar, allow the microphone, then press Start. If nothing changes, also check the privacy settings of the device.',
  'tuner.error.noDevice': 'No audio input was found. Plug in a microphone or an audio interface, then try again.',
  'tuner.error.failed':
    'The audio input could not start. Close the other applications that use the microphone, then try again.',
  'tuner.error.ended': 'The audio input stopped. Plug it back in, then press Start.',

  'tuner.help.title': 'Setting the input level',
  'tuner.help.peaks': 'The level meter is graduated in peak dBFS. Aim for peaks between −18 and −6 dBFS.',
  'tuner.help.clip': 'From −1 dBFS up, the signal clips and the measure degrades. Lower the gain.',
  'tuner.help.line': 'The nominal professional line level is +4 dBu, that is 1.228 V RMS.',
  'tuner.help.instrument':
    'A passive guitar or bass delivers a much lower instrument level. Plug it into a high impedance instrument input, of about 1 MΩ.',
  'tuner.help.phone':
    'With the microphone of a phone, bring the instrument within a few dozen centimetres and switch off the other sound sources.',
};
