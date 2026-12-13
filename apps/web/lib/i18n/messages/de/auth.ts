const auth = {
  loginTitle: 'Anmelden',
  signupTitle: 'Konto erstellen',
  signupPageTitle: 'Registrieren',
  tagline: 'Wie sichtbar ist deine Marke in ChatGPT, Gemini, Claude & Google?',
  name: 'Name',
  email: 'E-Mail',
  password: 'Passwort',
  passwordHint: 'Mindestens 8 Zeichen.',
  busy: 'Einen Moment …',
  noAccount: 'Noch kein Konto?',
  signupLink: 'Registrieren',
  haveAccount: 'Schon registriert?',
  loginLink: 'Anmelden',
  errors: {
    invalidCredentials: 'E-Mail oder Passwort ist falsch.',
    userExists: 'Zu dieser E-Mail gibt es bereits ein Konto.',
    passwordTooShort: 'Das Passwort muss mindestens 8 Zeichen haben.',
    invalidEmail: 'Bitte gib eine gültige E-Mail-Adresse ein.',
    generic: 'Das hat nicht geklappt. Bitte versuche es erneut.',
  },
  /** Registrierung, wenn die Adresse schon ein Konto hat (gehostet): bewusst ohne „es gibt ein Konto“ */
  exists: {
    text: 'Mit diesen Angaben konnten wir kein neues Konto anlegen. Hast du schon eins? Dann melde dich an oder setz dein Passwort zurück.',
    login: 'Anmelden',
    reset: 'Passwort zurücksetzen',
  },
  /** Registrierung aus der Kaufstrecke (/signup?next=/kaufen…) */
  purchase: {
    steps: 'Schritt 1 von 3 · Konto → Bestellung → Zahlung',
    title: 'Wohin sollen wir den Bericht schicken?',
    sub: 'Mit E-Mail und Passwort kommst du später wieder an Bericht und Maßnahmen.',
    product: (product: string, domain: string, price: string) => (domain ? `${product} für ${domain} · ${price} netto` : `${product} · ${price} netto`),
    submit: 'Weiter zur Bestellung',
  },
  signupForReport: 'Konto anlegen, um deinen Bericht zu bestellen',
  verifyHint: 'Wir schicken dir eine Mail, um deine Adresse zu bestätigen.',
  closed: {
    title: 'Registrierung geschlossen',
    text: 'Neue Konten können auf dieser Instanz nicht selbst angelegt werden. Bitte wende dich an die Person, die Askmetry hier betreibt.',
    toLogin: 'Zur Anmeldung',
  },
};
export default auth;
