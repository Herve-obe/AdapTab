// Texts of the first launch assistant (docs/SPEC.md section 4.1), in French and in English.
// The controls of the hand profile are shared with Settings: their texts are in `settings.ts`.

export const onboardingFr = {
  'onboarding.title': 'Créez votre profil de main',
  'onboarding.intro': 'Trois étapes suffisent. Vous pourrez tout modifier plus tard dans Réglages.',
  'onboarding.step': 'Étape {current} sur {total}',

  'onboarding.step1.title': 'Votre main de manche',
  'onboarding.step1.intro':
    'La main de manche est celle qui appuie sur les cordes. Indiquez les doigts que vous ne pouvez pas utiliser.',
  'onboarding.step2.title': 'Votre jeu',
  'onboarding.step2.intro': 'Ces réglages servent à calculer des doigtés à votre mesure.',
  'onboarding.step3.title': 'Noms des notes et récapitulatif',
  'onboarding.step3.intro': 'Choisissez comment les notes sont écrites, puis vérifiez votre profil.',

  'onboarding.recap.title': 'Votre profil',
  'onboarding.recap.hand': 'Main de manche',
  'onboarding.recap.hand.left': 'Gauche (guitariste droitier)',
  'onboarding.recap.hand.right': 'Droite (guitariste gaucher)',
  'onboarding.recap.fingers': 'Doigts indisponibles',
  'onboarding.recap.fingers.none': 'Aucun',
  'onboarding.recap.thumb': 'Pouce par-dessus le manche',
  'onboarding.recap.yes': 'Oui',
  'onboarding.recap.no': 'Non',
  'onboarding.recap.size': 'Taille de main',
  'onboarding.recap.instrument': 'Instrument par défaut',
  'onboarding.recap.notes': 'Noms des notes',
  'onboarding.recap.saved': 'Ce profil est enregistré sur cet appareil uniquement.',
} as const;

export const onboardingEn: Record<keyof typeof onboardingFr, string> = {
  'onboarding.title': 'Create your hand profile',
  'onboarding.intro': 'Three steps are enough. You can change everything later in Settings.',
  'onboarding.step': 'Step {current} of {total}',

  'onboarding.step1.title': 'Your fretting hand',
  'onboarding.step1.intro': 'The fretting hand is the one that presses the strings. Mark the fingers you cannot use.',
  'onboarding.step2.title': 'Your playing',
  'onboarding.step2.intro': 'These settings are used to work out fingerings that suit you.',
  'onboarding.step3.title': 'Note names and summary',
  'onboarding.step3.intro': 'Choose how notes are written, then check your profile.',

  'onboarding.recap.title': 'Your profile',
  'onboarding.recap.hand': 'Fretting hand',
  'onboarding.recap.hand.left': 'Left (right-handed guitarist)',
  'onboarding.recap.hand.right': 'Right (left-handed guitarist)',
  'onboarding.recap.fingers': 'Unavailable fingers',
  'onboarding.recap.fingers.none': 'None',
  'onboarding.recap.thumb': 'Thumb over the neck',
  'onboarding.recap.yes': 'Yes',
  'onboarding.recap.no': 'No',
  'onboarding.recap.size': 'Hand size',
  'onboarding.recap.instrument': 'Default instrument',
  'onboarding.recap.notes': 'Note names',
  'onboarding.recap.saved': 'This profile is saved on this device only.',
};
