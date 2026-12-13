// Konfiguration der gehosteten Version (siehe HOSTED.md). Einzige Stelle, an der ASKMETRY_HOSTED & Co. gelesen werden.

const env = (k: string) => process.env[k]?.trim() || undefined;
const num = (k: string, d: number) => { const v = Number(env(k)); return env(k) !== undefined && Number.isFinite(v) && v >= 0 ? v : d; };
const flag = (k: string, d: boolean) => { const v = env(k)?.toLowerCase(); return v === undefined ? d : !['0', 'false', 'no', 'off'].includes(v); };

export type ReportTier = 'compact' | 'strategy';
export type ReportKind = 'initial' | 'remeasure';
export type PaymentProvider = 'stripe' | 'fake';

/** Gehostete Version an? (ASKMETRY_HOSTED=1) */
export const isHosted = () => flag('ASKMETRY_HOSTED', false);

/** Betreiber der gehosteten Version (Fußzeile in Mails und PDF). Selbsthosting zeigt ihn nicht. */
export const OPERATOR_LINE = 'lindotech GmbH · Eppendorfer Weg 151 · 20253 Hamburg';

/** Öffentliche Basis-URL ohne Schrägstrich am Ende. */
export function publicUrl(): string {
  return (env('ASKMETRY_PUBLIC_URL') ?? env('BETTER_AUTH_URL') ?? 'http://localhost:3010').replace(/\/+$/, '');
}

/** Umfang je Bericht (Fragen, Wettbewerber, Wiederholungen, KIs). */
export const REPORT_SCOPE: Record<ReportTier, { prompts: number; competitors: number; repetitions: number; engines: string[] }> = {
  compact: { prompts: 20, competitors: 3, repetitions: 2, engines: ['chatgpt', 'claude', 'gemini', 'perplexity', 'google_aio', 'google_ai_mode'] },
  strategy: { prompts: 60, competitors: 5, repetitions: 2, engines: ['chatgpt', 'claude', 'gemini', 'perplexity', 'google_aio', 'google_ai_mode'] },
};

/**
 * So viele aktive Fragen braucht ein Erstbericht mindestens für den automatischen Start nach der Zahlung. Darunter wartet
 * der Bericht auf den Startknopf (der Kunde darf bewusst kürzen, soll das aber selbst bestätigen).
 */
export const REPORT_MIN_PROMPTS = 5;

/**
 * Parallele Abfragen einer Berichtsmessung. Mit dem Runner-Standard (4 / 2 je Anbieter) brauchte ein
 * Strategiebericht (damals 840 Abfragen) gut zwei Stunden. `perProvider` gilt je Anbieter, nicht je KI: google_aio und
 * google_ai_mode teilen sich DataForSEO (dort liegt der Engpass); Claude läuft als Batch und belegt keine Plätze.
 * Perplexity drosselt seine Anfrage-Starts zusätzlich selbst (engines/perplexity.ts, ASKMETRY_PERPLEXITY_QPS).
 */
export const REPORT_CONCURRENCY = { total: 18, perProvider: 6 };

/**
 * Umfang des Gratis-Schnell-Checks. Ziel: in 2–3 Minuten fertig (Discovery ~35 s, Messung ~45 s, Maßnahmen ~20 s).
 * Dafür misst der Check weniger Fragen als früher (8 statt 10) und fragt alle KIs gleichzeitig (`concurrency`).
 * Berichte (REPORT_SCOPE) sind davon unberührt.
 */
export const CHECK_SCOPE = {
  /** so viele Fragen erzeugt die Discovery (= Standortbestimmung), gemessen werden die ersten `measured` */
  generated: 20,
  measured: 8,
  competitors: 5,
  // Perplexity misst wie Gemini und Google alle `measured` Fragen (nur ChatGPT ist über engineMaxPrompts gekürzt)
  engines: ['gemini', 'perplexity', 'google_aio', 'google_ai_mode', 'chatgpt'],
  engineMaxPrompts: { chatgpt: 4 } as Record<string, number>,
  repetitions: 1,
  /** parallele Abfragen der Check-Messung (Berichte: REPORT_CONCURRENCY) */
  concurrency: { total: 12, perProvider: 6 },
  /** Zahl der vollständig gezeigten Maßnahmen im Teaser */
  freeRecommendations: 1,
  /** unter so vielen ausgewerteten Antworten zeigt der Teaser keinen Sichtbarkeitswert, nur die Zählung */
  minResponsesForScore: 12,
};

/**
 * Version des Einwilligungstexts „Erinnere mich an meine Ergebnisse und schick mir Tipps“ auf der Check-Seite
 * (apps/web, check.notify.consent). Bei jeder Änderung des Texts hochzählen – gespeichert wird die Version, der zugestimmt wurde.
 */
export const CHECK_CONSENT_VERSION = '2026-11-07';

/** So viele Tage nach dem Fertigwerden nimmt ein Check noch eine Adresse an („Ergebnis per Mail sichern“); danach ist die Karte weg. */
export const CHECK_SAVE_DAYS = 7;

/** Bestätigungsmails des Schnell-Checks je IP in 24 h (alle Checks und Adressen zusammen). */
export const CHECK_VERIFY_MAILS_PER_IP = 10;

/** Stunden nach dem fertigen Check bis zur Erinnerungsmail (nur mit Einwilligung und ohne Kauf). */
export const CHECK_REMINDER_HOURS = 24;

/** So viele neueste Antworten zeigt die Warteansicht live. */
export const CHECK_LIVE_ANSWERS = 6;

/** Grenzen beim Bearbeiten der Fragen auf der Check-Seite (gleiche Regeln wie sanitizePrompts). */
/** Grenzen der Themen für den Strategiebericht (Discovery-Vorschlag und Bearbeitung auf der Check-Seite). */
export const TOPICS = { min: 4, max: 6, minLength: 2, maxLength: 40 };

export const CHECK_QUESTION_RULES = { max: 20, minLength: 10, maxLength: 300, maxWithBrand: 2, editsPerHour: 120 };

/** Version der AGB, der beim Kauf zugestimmt wird (bei Änderung der AGB hochzählen). */
export const TERMS_VERSION = '2026-12-13';

/** Tage nach einem fertigen Bericht bis zur Erinnerung an die Nachmessung. */
export const REMEASURE_REMINDER_DAYS = 56;

export interface HostedConfig {
  hosted: boolean;
  publicUrl: string;
  checksEnabled: boolean;
  checkDailyBudgetUsd: number;
  checkLimitPerIp: number;
  checkLimitPerEmail: number;
  checkCacheDays: number;
  globalDailyBudgetUsd: number;
  reportBudgetUsd: Record<ReportTier, number>;
  payments: PaymentProvider;
  stripe: {
    secretKey?: string; webhookSecret?: string; automaticTax: boolean; taxRateId?: string;
    prices: { compact?: string; strategy?: string; remeasure_compact?: string; remeasure_strategy?: string };
  };
  /** Anzeigepreise in Cent (netto) und durchgestrichene Listenpreise */
  priceCents: { compact: number; strategy: number; remeasure_compact: number; remeasure_strategy: number };
  listPriceCents: { compact: number; strategy: number };
  mail: { smtpUrl?: string; from: string; outbox?: string };
  turnstile: { siteKey?: string; secretKey?: string };
  telegram: { botToken?: string; chatId?: string };
}

export function hostedConfig(): HostedConfig {
  const smtpUrl = env('SMTP_URL');
  const payments = env('ASKMETRY_PAYMENTS') === 'fake' ? 'fake' : 'stripe';
  return {
    hosted: isHosted(),
    publicUrl: publicUrl(),
    checksEnabled: flag('ASKMETRY_CHECKS_ENABLED', true),
    checkDailyBudgetUsd: num('ASKMETRY_CHECK_DAILY_BUDGET_USD', 10),
    checkLimitPerIp: num('ASKMETRY_CHECK_LIMIT_PER_IP', 3),
    checkLimitPerEmail: num('ASKMETRY_CHECK_LIMIT_PER_EMAIL', 3),
    checkCacheDays: num('ASKMETRY_CHECK_CACHE_DAYS', 30),
    globalDailyBudgetUsd: num('ASKMETRY_GLOBAL_DAILY_BUDGET_USD', 150),
    reportBudgetUsd: { compact: num('ASKMETRY_REPORT_BUDGET_USD_COMPACT', 40), strategy: num('ASKMETRY_REPORT_BUDGET_USD_STRATEGY', 120) },
    payments,
    stripe: {
      secretKey: env('STRIPE_SECRET_KEY'), webhookSecret: env('STRIPE_WEBHOOK_SECRET'),
      automaticTax: flag('STRIPE_AUTOMATIC_TAX', false), taxRateId: env('STRIPE_TAX_RATE_ID'),
      prices: {
        compact: env('STRIPE_PRICE_COMPACT'), strategy: env('STRIPE_PRICE_STRATEGY'),
        remeasure_compact: env('STRIPE_PRICE_REMEASURE_COMPACT'), remeasure_strategy: env('STRIPE_PRICE_REMEASURE_STRATEGY'),
      },
    },
    priceCents: {
      compact: num('ASKMETRY_PRICE_COMPACT_CENTS', 7900), strategy: num('ASKMETRY_PRICE_STRATEGY_CENTS', 24900),
      remeasure_compact: num('ASKMETRY_PRICE_REMEASURE_COMPACT_CENTS', 3900), remeasure_strategy: num('ASKMETRY_PRICE_REMEASURE_STRATEGY_CENTS', 11900),
    },
    listPriceCents: { compact: num('ASKMETRY_PRICE_COMPACT_LIST_CENTS', 9900), strategy: num('ASKMETRY_PRICE_STRATEGY_LIST_CENTS', 29900) },
    mail: {
      smtpUrl, from: env('MAIL_FROM') ?? 'Askmetry <noreply@localhost>',
      outbox: env('ASKMETRY_MAIL_OUTBOX') ?? (smtpUrl ? undefined : '.mail-outbox'),
    },
    turnstile: { siteKey: env('TURNSTILE_SITE_KEY'), secretKey: env('TURNSTILE_SECRET_KEY') },
    telegram: { botToken: env('TELEGRAM_BOT_TOKEN'), chatId: env('TELEGRAM_CHAT_ID') },
  };
}

/** Preis-Schlüssel für Stripe/Anzeige je Bericht. */
export const priceKey = (tier: ReportTier, kind: ReportKind) => (kind === 'remeasure' ? `remeasure_${tier}` : tier) as keyof HostedConfig['priceCents'];

/** Fehlende Pflichtwerte für den Betrieb (Start-Check im Worker/Web; leer = alles da). Fake-Zahlung in Produktion ist ein Fehler. */
export function hostedConfigProblems(c: HostedConfig = hostedConfig(), production = process.env.NODE_ENV === 'production'): string[] {
  if (!c.hosted) return [];
  const p: string[] = [];
  if (!process.env.ASKMETRY_PUBLIC_URL?.trim()) p.push('ASKMETRY_PUBLIC_URL fehlt');
  if (c.payments === 'fake' && production) p.push('ASKMETRY_PAYMENTS=fake ist in Produktion nicht erlaubt');
  if (c.payments === 'stripe') {
    if (!c.stripe.secretKey) p.push('STRIPE_SECRET_KEY fehlt');
    if (!c.stripe.webhookSecret) p.push('STRIPE_WEBHOOK_SECRET fehlt');
    for (const [k, v] of Object.entries(c.stripe.prices)) if (!v) p.push(`Stripe-Preis für ${k} fehlt (STRIPE_PRICE_${k.toUpperCase()})`);
    if (!c.stripe.automaticTax && !c.stripe.taxRateId) p.push('STRIPE_TAX_RATE_ID fehlt (oder STRIPE_AUTOMATIC_TAX=1)');
  }
  if (production && !c.mail.smtpUrl) p.push('SMTP_URL fehlt (Mails landen sonst nur in der Outbox)');
  // Ohne Schlüssel scheitert jede Abfrage dieser KI sofort – Checks und Berichte würden still eine KI zu wenig liefern
  if (production && process.env.ASKMETRY_MOCK_ENGINES !== '1') {
    const keys: Record<string, string[]> = {
      chatgpt: ['OPENAI_API_KEY'], claude: ['ANTHROPIC_API_KEY'], gemini: ['GEMINI_API_KEY'], perplexity: ['PERPLEXITY_API_KEY'],
      google_aio: ['DATAFORSEO_LOGIN', 'DATAFORSEO_PASSWORD'], google_ai_mode: ['DATAFORSEO_LOGIN', 'DATAFORSEO_PASSWORD'],
    };
    const used = new Set([...CHECK_SCOPE.engines, ...REPORT_SCOPE.compact.engines, ...REPORT_SCOPE.strategy.engines]);
    const missing = new Set([...used].flatMap((e) => keys[e] ?? []).filter((k) => !process.env[k]?.trim()));
    for (const k of missing) p.push(`${k} fehlt (KI-Suche fällt in Checks und Berichten aus)`);
  }
  if (production && (!c.turnstile.siteKey || !c.turnstile.secretKey)) p.push('TURNSTILE_SITE_KEY/TURNSTILE_SECRET_KEY fehlen (Bot-Schutz beim Check aus)');
  return p;
}
