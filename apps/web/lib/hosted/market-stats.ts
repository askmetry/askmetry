// Marktzahlen für „Warum das zählt“ (Check-Ergebnis) und die Zeile unter dem Hero der Startseite.
// Einzige Stelle für Zahl, Satz, Quelle, Datum und URL – in den Textbausteinen (i18n) steht keine dieser Zahlen.
// Geprüft gegen die Bitkom-Presseinformation vom 20.11.2025. Nichts verschärfen: „zumindest manchmal“ und „häufig“ gehören
// zur Aussage; die Bezugsgröße der 24 % nennt Bitkom nicht – deshalb steht dort keine.
type Text = { de: string; en: string };

export interface MarketStat {
  /** Prozentwert wie in der Quelle */
  value: number;
  /** Satz hinter der Zahl („50 % …“) */
  sentence: Text;
}

export const MARKET_SOURCE = {
  publisher: 'Bitkom Research',
  /** Datum der Presseinformation */
  published: '2025-11-20',
  year: 2025,
  url: 'https://www.bitkom.org/Presse/Presseinformation/Internet-Suche-Wandel-Haelfte-nutzt-KI-Chats',
  sample: { respondents: 1156, internetUsers: 1030, minAge: 16, fieldwork: 'KW 39–43 2025' },
  /** vollständige Quellenzeile */
  line: {
    de: 'Quelle: Bitkom Research, repräsentative telefonische Befragung von 1.156 Personen ab 16 Jahren in Deutschland, darunter 1.030 Internetnutzerinnen und -nutzer, KW 39–43 2025.',
    en: 'Source: Bitkom Research, representative telephone survey of 1,156 people aged 16 and over in Germany, including 1,030 internet users, calendar weeks 39–43, 2025.',
  } as Text,
  /** Kurzform für einzeilige Verweise */
  short: { de: 'Bitkom, 2025', en: 'Bitkom, 2025' } as Text,
} as const;

export const MARKET_STATS = {
  /** nutzen zumindest manchmal einen KI-Chat statt der klassischen Internetsuche (Basis: Internetnutzerinnen und -nutzer) */
  aiChat: {
    value: 50,
    sentence: {
      de: 'der Internetnutzerinnen und -nutzer in Deutschland nutzen zumindest manchmal einen KI-Chat statt der klassischen Internetsuche.',
      en: 'of internet users in Germany at least sometimes use an AI chat instead of a classic internet search.',
    },
  },
  /** nutzen häufig die KI-Zusammenfassung der Suchmaschine (Bezugsgröße von Bitkom nicht genannt) */
  aiSummary: {
    value: 24,
    sentence: {
      de: 'nutzen häufig die KI-Zusammenfassung der Suchmaschine, ohne die Suchergebnisse zu betrachten.',
      en: 'often use the search engine’s AI summary without looking at the search results.',
    },
  },
} satisfies Record<string, MarketStat>;

/** Einzeiler ohne Grafik (Check-Ergebnis ab Score 60): dieselbe Aussage wie `aiChat`, mit Kurzquelle. */
export const MARKET_ONE_LINER: Text = {
  de: 'Die Hälfte der Internetnutzerinnen und -nutzer in Deutschland nutzt zumindest manchmal einen KI-Chat statt der klassischen Internetsuche',
  en: 'Half of internet users in Germany at least sometimes use an AI chat instead of a classic internet search',
};

/** „50 %“ (de) bzw. „50%“ (en) */
export const statLabel = (s: MarketStat, locale: 'de' | 'en') => (locale === 'en' ? `${s.value}%` : `${s.value} %`);
