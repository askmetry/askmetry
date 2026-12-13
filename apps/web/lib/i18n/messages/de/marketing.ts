// Öffentliche Startseite der gehosteten Version (askmetry.ai). Ehrlich: keine Garantie auf Nennungen, Anker nur „typischerweise“.
// Preise kommen als fertig formatierte Strings (aus hostedConfig), damit sie an einer Stelle konfiguriert bleiben.
import { CHECK_SCOPE } from '@askmetry/core/hosted/config';

// Umfang des Gratis-Checks aus CHECK_SCOPE (eine Quelle der Wahrheit für Zahlen in Texten)
const CHECK_Q = CHECK_SCOPE.measured;
const CHECK_Q_CHATGPT = Math.min(CHECK_SCOPE.measured, CHECK_SCOPE.engineMaxPrompts.chatgpt ?? CHECK_SCOPE.measured);

const marketing = {
  meta: {
    title: 'Askmetry – Konkrete Maßnahmen für mehr Sichtbarkeit in ChatGPT, Gemini und Google AI',
    description:
      'Askmetry prüft, ob ChatGPT, Gemini und Google AI deine Firma nennen, wer statt dir empfohlen wird – und leitet konkrete Maßnahmen ab, sortiert nach Wirkung. Gratis-Schnell-Check per URL, Bericht einmalig statt Abo.',
    ogTitle: 'Was du tun kannst, damit ChatGPT und Google AI dich öfter nennen',
  },
  nav: {
    label: 'Hauptnavigation',
    how: "So funktioniert's",
    pricing: 'Preise',
    faq: 'FAQ',
    signIn: 'Anmelden',
    myReports: 'Zu meinen Berichten',
    skip: 'Zum Inhalt springen',
    home: 'Askmetry – Startseite',
  },
  hero: {
    eyebrow: 'KI-Sichtbarkeit · Konkrete Maßnahmen · Kein Abo',
    title: 'Nennt ChatGPT deine Firma – oder deine Wettbewerber?',
    sub: 'Gib deine Website ein. In 2–3 Minuten siehst du, wo ChatGPT, Gemini und Google AI dich nennen, wo andere vorn liegen – und was du tun kannst.',
    /** Zeile unter dem Hero: Zahl und Satz kommen aus lib/hosted/market-stats.ts */
    statSource: 'Quelle',
    priceLine: (from: string) => `Bericht ab ${from} netto, einmalig. Kein Abo.`,
    points: ['Schnell-Check kostenlos', 'Ohne Konto, ohne E-Mail', 'Gehostet in Deutschland'],
  },
  form: {
    label: 'Adresse deiner Website',
    placeholder: 'deine-firma.de',
    submit: 'Jetzt gratis prüfen',
    submitting: 'Wird gestartet …',
    errors: {
      empty: 'Bitte gib die Adresse deiner Website ein, z. B. deine-firma.de.',
      invalid_url: 'Das sieht nicht nach einer Website-Adresse aus. Versuch es z. B. mit deine-firma.de.',
      unreachable: 'Diese Website konnten wir nicht abrufen. Stimmt die Adresse?',
      rate_limited: 'Von deinem Anschluss wurden heute schon mehrere Checks gestartet. Bitte versuch es morgen wieder.',
      disabled: 'Gerade können wir keine neuen Gratis-Checks starten. Bitte versuch es später wieder.',
      generic: 'Das hat gerade nicht geklappt. Bitte versuch es in ein paar Minuten noch einmal.',
    },
  },
  preview: {
    badge: 'Beispiel · erfundene Marke',
    brand: 'Nordwerk',
    measured: 'Standortbestimmung · 240 Antworten',
    score: 'KI-Sichtbarkeit',
    verdict: 'Selten sichtbar',
    sentence: 'In 28 von 240 Antworten genannt – Anbieter A in 149.',
    engines: 'Je KI-Suche',
    ranking: 'Wer in der KI-Suche vorne liegt',
    you: 'Du',
    competitor: (letter: string) => `Anbieter ${letter}`,
    found: '9 Maßnahmen gefunden',
    topLabel: 'Wichtigste zuerst',
    insight: 'Eintrag auf vergleichsportal-beispiel.de anlegen – die KIs zitieren das Portal in 24 % der Antworten, Nordwerk steht dort nicht.',
    engineNames: { chatgpt: 'ChatGPT', claude: 'Claude', gemini: 'Gemini', perplexity: 'Perplexity', google_aio: 'Google-Übersicht', google_ai_mode: 'Google KI-Modus' },
  },
  measure: {
    title: 'Du bekommst Maßnahmen – nicht nur Messwerte',
    sub: 'Askmetry leitet aus deiner Messung ab, was dir fehlt – und was du dagegen tust.',
    kindsTitle: 'Typische Maßnahmen',
    kinds: [
      { cat: 'external', title: 'Auf die richtigen Portale', text: 'Verzeichnisse, Vergleichsportale und Fachmedien, die die KIs zitieren.' },
      { cat: 'content', title: 'Fehlende Seiten und Inhalte', text: 'Vergleichsseiten, Antworten auf Kundenfragen, klare Leistungsseiten.' },
      { cat: 'community', title: 'Bewertungen und Erwähnungen', text: 'Wo sie in deiner Branche zählen – und wie du mehr bekommst.' },
      { cat: 'tech', title: 'Technik und strukturierte Daten', text: 'KI-Suchroboter zulassen, Schema.org ergänzen – fertig für deine Agentur.' },
    ],
    plan: 'Im Strategiebericht: die wichtigsten Maßnahmen als 30-Tage-Plan.',
    reportTitle: 'Was im Bericht steht',
    card: {
      label: 'So sieht eine Maßnahme aus',
      rank: 'Maßnahme 1 von 9',
      cat: 'external',
      title: 'Eintrag auf vergleichsportal-beispiel.de anlegen',
      impactLabel: 'Wirkung',
      impact: 'Große Wirkung',
      whyTitle: 'Warum',
      why: 'ChatGPT und Google AI zitieren dieses Portal in 24 % der Antworten. Anbieter A und B haben dort ein Profil, Nordwerk nicht.',
      stepsTitle: 'So gehst du vor',
      steps: [
        'Firmenprofil auf vergleichsportal-beispiel.de anlegen oder bestehendes übernehmen',
        'Leistungen, Einsatzgebiet und Ansprechpartner so beschreiben wie auf deiner Website',
        'Drei zufriedene Kunden bitten, dort eine Bewertung zu schreiben',
      ],
      promptTitle: 'Fertiger Prompt für deine KI',
      prompt: 'Schreib mir einen Profiltext für vergleichsportal-beispiel.de für Nordwerk. Nutze die Leistungen von nordwerk-beispiel.de …',
    },
  },
  how: {
    title: "So funktioniert's",
    steps: [
      {
        title: 'URL eingeben',
        text: 'Ein Agent arbeitet seine Checkliste ab – du schaust live zu.',
      },
      {
        title: 'Ergebnis sofort sehen',
        text: 'Dein Sichtbarkeitswert, die Zahl der Maßnahmen – und eine davon vollständig.',
      },
      {
        title: 'Maßnahmen umsetzen',
        text: 'Der Bericht bringt alle Maßnahmen mit Schritten und fertigen Prompts – online und als PDF.',
      },
    ],
    result: { score: 'KI-Sichtbarkeit', found: '9 Verbesserungsmaßnahmen gefunden', example: 'z. B. Eintrag auf vergleichsportal-beispiel.de anlegen' },
    plan: {
      title: '30-Tage-Plan im Strategiebericht',
      rows: [
        { when: 'Woche 1', what: 'Voraussetzungen, z. B. KI-Suchroboter zulassen' },
        { when: 'Woche 2–3', what: 'Vergleichs- und Themenseiten' },
        { when: 'Woche 4', what: 'Portale und Bewertungen' },
      ],
    },
    checklist: ['Website lesen', 'Angebot und Wettbewerber erkennen', 'Kundenfragen formulieren', 'KI-Suchen befragen', 'Maßnahmen ableiten'],
    notes: {
      check: 'Gratis · ca. 2–3 Minuten',
      result: 'Ohne E-Mail · direkt im Browser',
      report: (from: string) => `Bericht ab ${from} netto, einmalig`,
    },
  },
  /** Punkte „Was im Bericht steht“ (Liste im Abschnitt „Nicht nur messen“) und gemeinsame Beschriftungen der Beispielkarte */
  get: {
    items: [
      { title: 'Maßnahmen, nach Wirkung sortiert', text: 'Mit Begründung, Schritten und fertigem Prompt.' },
      { title: 'Dein Stand in einer Zahl', text: 'KI-Sichtbarkeit von 0 bis 100, je KI-Suche.' },
      { title: 'Wer statt dir genannt wird', text: 'Je Frage, mit allen Antworten im Volltext.' },
      { title: 'Welche Quellen die KIs nutzen', text: 'Und wo du dort noch fehlst.' },
      { title: 'PDF per E-Mail', text: 'Zum Weiterleiten an Chef, Team oder Agentur.' },
    ],
    copyPrompt: 'Prompt kopieren',
    cats: { content: 'Eigene Inhalte', external: 'Auf anderen Seiten', community: 'Community', tech: 'Technik' },
  },
  pricing: {
    title: 'Preise',
    sub: 'Einmal zahlen, kein Abo. Der Schnell-Check ist gratis.',
    beta: 'Beta-Preis',
    instead: (list: string) => `regulär später ${list}`,
    net: 'netto, einmalig',
    popular: 'Empfohlen',
    entry: 'Zum Einstieg',
    cta: 'Mit Gratis-Check starten',
    ctaNote: 'Kaufen kannst du direkt nach dem Schnell-Check.',
    compact: {
      name: 'Standortbestimmung',
      for: 'Wo stehst du – und was bringt am meisten?',
      features: [
        '20 Kundenfragen, je 2× in 6 KI-Suchen (240 Antworten)',
        'Vergleich mit bis zu 3 Wettbewerbern',
        'Alle Maßnahmen mit Schritten und fertigen Prompts',
        'Die wichtigsten Quellen der KIs',
        'PDF-Bericht per E-Mail',
      ],
    },
    strategy: {
      name: 'Strategiebericht',
      for: 'Dein Fahrplan: alle Maßnahmen nach Themen, dazu der 30-Tage-Plan.',
      highlight: '30-Tage-Plan: was du in welcher Woche umsetzt',
      features: [
        '60 Kundenfragen nach Themen, je 2× in 6 KI-Suchen (720 Antworten)',
        'Vergleich mit bis zu 5 Wettbewerbern',
        'Quellen je Thema',
        'Alles aus der Standortbestimmung',
      ],
    },
    remeasure: {
      title: 'Nachmessung',
      text: (compact: string, strategy: string) =>
        `Dieselben Fragen nach 2–3 Monaten, mit Vorher-nachher-Vergleich. ${compact} zur Standortbestimmung, ${strategy} zum Strategiebericht. Nicht im Preis enthalten.`,
    },
    compare: {
      title: 'Zum Vergleich',
      agency: 'GEO-Audit einer Agentur',
      agencyPrice: 'typischerweise ab ca. 1.500 €',
      tool: 'Tracking-Tool im Abo',
      toolPrice: 'ab ca. 95 € im Monat – über 1.100 € im Jahr',
      source: 'Typische Marktpreise, eigene Recherche, Stand 11/2026.',
      us: 'Askmetry: Standortbestimmung + Nachmessung',
      usPrice: (sum: string) => `${sum} netto`,
      note: 'Nicht gleichwertig: Abo-Tools messen laufend. Für den Start reicht vielen eine Messung plus Nachmessung.',
    },
    legal: 'Alle Preise netto zzgl. USt. Nur für Unternehmen. Rechnung mit ausgewiesener Umsatzsteuer (bzw. Reverse-Charge-Hinweis).',
  },
  honest: {
    title: 'Ehrlich gemessen',
    sub: 'Wir zeigen, was gemessen wurde – und wo die Grenzen liegen.',
    points: [
      {
        title: 'Echte Antworten mit Live-Websuche',
        text: 'ChatGPT, Claude, Gemini und Perplexity über die offiziellen Schnittstellen mit Websuche; bei Google die echte Ergebnisseite.',
      },
      {
        title: 'Mehrfach gefragt, Schwankung offen',
        text: 'Jede Frage zweimal je KI. Du siehst, auf wie vielen Antworten eine Zahl beruht.',
      },
      {
        title: 'Schnittstelle ist nicht gleich App',
        text: 'Verlauf, Standort und Personalisierung fehlen. Die Werte sind eine belastbare Tendenz, kein Bildschirmfoto.',
      },
      {
        title: 'Keine Garantie auf Platzierungen',
        text: 'Niemand kann Nennungen garantieren. Wir empfehlen nur Maßnahmen, die ein kleines Team umsetzen kann und die durch deine Messung belegt sind.',
      },
    ],
    notYet: 'Noch nicht dabei: Microsoft Copilot.',
  },
  trust: {
    title: 'Gehostet in Deutschland · Open Source',
    hosting: {
      title: 'Gehostet in Deutschland',
      text: 'Server in Deutschland (Hetzner), Betreiber: lindotech GmbH, Hamburg. Die Fragen gehen an die KI-Anbieter, teils mit Verarbeitung in den USA. Keine Tracking-Cookies, keine Werbe- oder Analyse-Tools. Bot-Schutz: Cloudflare Turnstile. Einen AV-Vertrag gibt es online.',
      avv: 'Zum AV-Vertrag',
    },
    oss: {
      title: 'Open Source (AGPL)',
      text: 'Sieh nach, wie gemessen wird – oder betreibe Askmetry mit eigenen API-Schlüsseln selbst.',
      link: 'Code auf GitHub',
    },
  },
  faq: {
    title: 'Häufige Fragen',
    items: [
      {
        q: 'Was ist der Unterschied zu Abo-Tools?',
        a: 'Tracking-Tools messen laufend und kosten jeden Monat. Das lohnt sich, wenn du wöchentlich optimierst. Askmetry ist ein einmaliger Bericht: Stand messen, umsetzen, nach 2–3 Monaten nachmessen. Für viele Firmen reicht das, gerade am Anfang.',
      },
      {
        q: 'Wie lange dauert es?',
        a: 'Der Schnell-Check dauert meist 2–3 Minuten. Du siehst dabei, welchen Punkt seiner Checkliste der Agent gerade abarbeitet, und danach sofort das Ergebnis – ohne E-Mail-Adresse. Ein Bericht startet direkt nach der Zahlung und ist meist in unter einer Stunde fertig, spätestens nach 24 Stunden. Du bekommst eine E-Mail.',
      },
      {
        q: 'Welche KIs werden gemessen?',
        a: `Im Bericht: ChatGPT, Claude, Gemini, Perplexity, Google AI Overviews und der Google KI-Modus. Der Gratis-Check fragt Gemini, Perplexity und beide Google-Varianten zu ${CHECK_Q} Fragen und ChatGPT zu den ersten ${CHECK_Q_CHATGPT}, jeweils einmal. Microsoft Copilot ist noch nicht dabei.`,
      },
      {
        q: 'Gibt es eine Garantie, dass ich danach genannt werde?',
        a: 'Nein, und das kann niemand seriös. KIs stellen ihre Antworten jedes Mal neu zusammen. Wir zeigen dir, welche Maßnahmen nach deinen Daten am ehesten helfen, und mit der Nachmessung siehst du, ob sie gewirkt haben.',
      },
      {
        q: 'Was genau sind die Maßnahmen?',
        a: 'Konkrete Aufgaben, die sich aus deiner Messung ergeben: zum Beispiel ein Eintrag auf einem Portal, das die KIs oft zitieren, eine fehlende Vergleichs- oder FAQ-Seite, strukturierte Daten oder mehr Bewertungen. Jede Maßnahme hat eine Begründung, Schritte, eine Einschätzung der Wirkung und einen fertigen Prompt. Im Strategiebericht kommen die wichtigsten zusätzlich als 30-Tage-Plan.',
      },
      {
        q: 'Brauche ich technisches Wissen?',
        a: 'Nein. Jede Maßnahme kommt mit Schritten und einem fertigen Prompt, den du in deine KI kopieren kannst. Technische Punkte sind so beschrieben, dass du sie an deine Webagentur weitergeben kannst.',
      },
      {
        q: 'Was passiert mit meinen Daten?',
        a: 'Für den Schnell-Check speichern wir deine Website-Adresse, die erzeugten Fragen und die KI-Antworten; deine E-Mail-Adresse nur, wenn du dich benachrichtigen lässt (beim Check; unbestätigt löschen wir sie nach 7 Tagen, bestätigt mit dem Check nach 90 Tagen ohne Kauf), ein Konto anlegst oder kaufst. Für die Begrenzung der Gratis-Checks nutzen wir statt deiner IP-Adresse nur einen Hashwert und löschen ihn nach 7 Tagen; Server-Logs löschen wir nach 14 Tagen. An die KI-Anbieter gehen die Fragen, Marken- und Wettbewerbernamen und Inhalte deiner öffentlichen Website – nicht dein Name oder deine E-Mail-Adresse. Details stehen in der Datenschutzerklärung.',
      },
      {
        q: 'Bekomme ich eine Rechnung?',
        a: 'Ja, mit ausgewiesener Umsatzsteuer (bzw. Reverse-Charge-Hinweis). Bezahlt wird über Stripe; deine USt-IdNr. kannst du dabei angeben. Alle Preise sind Nettopreise.',
      },
      {
        q: 'Warum nur für Unternehmen?',
        a: 'Der Bericht ist für Firmen, Selbstständige und Organisationen gedacht, die mit ihrer Website Kunden gewinnen. Wir verkaufen deshalb nur an Unternehmer im Sinne von § 14 BGB. Das hält die Abwicklung schlank und den Preis niedrig.',
      },
      {
        q: 'Was passiert nach dem Kauf?',
        a: 'Zum Kauf legst du ein Konto mit deiner E-Mail-Adresse an und bestätigst, dass du als Unternehmen kaufst. Die Messung startet direkt nach der Zahlung – die Fragen kannst du vorher auf deiner Check-Seite anpassen. Wenn der Bericht fertig ist, bekommst du ihn per E-Mail als PDF und kannst ihn online ansehen. Nach etwa 8 Wochen erinnern wir dich einmal an die Nachmessung – abbestellbar mit einem Klick.',
      },
      {
        q: 'Kann ich Askmetry selbst betreiben?',
        a: 'Ja. Askmetry ist Open Source (AGPL). Mit eigenen API-Schlüsseln kannst du es auf deinem Server betreiben und regelmäßig messen. Die Anleitung steht auf GitHub.',
      },
    ],
  },
  final: {
    title: 'Finde heraus, was du verbessern kannst.',
    sub: 'Kostenlos, ohne E-Mail. Ergebnis in 2–3 Minuten.',
  },
  footer: {
    claim: 'KI-Sichtbarkeit messen und verbessern – ehrlich, einmalig, ohne Abo.',
    legalLabel: 'Rechtliches',
    imprint: 'Impressum',
    privacy: 'Datenschutz',
    terms: 'AGB',
    dpa: 'AV-Vertrag',
    subprocessors: 'Unterauftragnehmer',
    github: 'GitHub',
    copyright: (year: number) => `© ${year} lindotech GmbH, Hamburg`,
  },
};
export default marketing;
