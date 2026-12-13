// Beispielbericht für die Website: eine frei erfundene Marke mit frei erfundenen Zahlen – ohne Datenbank, ohne KI-Aufrufe.
// Alles hier ist ausgedacht: Marke „Nordwerk“ (nordwerk-beispiel.de), Wettbewerber „Anbieter A/B/C“, Quellen mit
// „-beispiel.de“. Keine echten Kunden-, Mess- oder Website-Daten. Die Antworten entstehen aus einem festen Zufallsstrom
// (gleicher Aufruf → gleicher Bericht); die Maßnahmen berechnen die normalen Regeln aus diesen erfundenen Daten.
// Erzeugen: pnpm --filter @askmetry/report sample   (schreibt nach apps/web/public/beispiel/)
import { buildCandidates } from '@askmetry/core/recommend/rules';
import type { Lang } from '@askmetry/core/present';
import type { ReportInput, RunRow } from './data.ts';
import { loadGuide } from './guide.ts';

/** Vermerk, den jede Seite des Beispielberichts trägt (renderModelPdf, Option `mark`). */
export const SAMPLE_MARK: Record<Lang, string> = { de: 'Beispiel · erfundene Marke und Zahlen', en: 'Example · fictional brand and numbers' };

type RecData = ReportInput['current']['data'];

const ENGINES = ['chatgpt', 'claude', 'gemini', 'perplexity', 'google_aio', 'google_ai_mode'] as const;
const REPETITIONS = 2;

const QUESTIONS = [
  'Welcher Anbieter für Gebäudetechnik in Hamburg ist zu empfehlen?',
  'Wer wartet Lüftungsanlagen in Bürogebäuden zuverlässig?',
  'Was kostet die Wartung einer Heizungsanlage im Gewerbe pro Jahr?',
  'Welche Firma übernimmt die Gebäudeautomation für ein mittelgroßes Bürohaus?',
  'Wer bietet einen 24-Stunden-Notdienst für Kälte- und Klimatechnik?',
  'Welche Anbieter modernisieren alte Heizungsanlagen in Gewerbeimmobilien?',
  'Worauf sollte ich bei einem Wartungsvertrag für Gebäudetechnik achten?',
  'Welcher Dienstleister ist gut für Energieoptimierung in Lagerhallen?',
  'Wer plant und installiert Wärmepumpen für Gewerbeobjekte in Norddeutschland?',
  'Welche Firmen bieten Fernüberwachung für technische Gebäudeausrüstung?',
  'Wie finde ich einen guten Partner für die Instandhaltung von Lüftung und Klima?',
  'Welcher Anbieter für Gebäudetechnik hat gute Bewertungen?',
  'Wer macht hydraulischen Abgleich für große Gebäude?',
  'Welche Unternehmen übernehmen den Betrieb der Haustechnik komplett?',
  'Was ist eine gute Alternative zu Anbieter A für Gebäudetechnik?',
  'Anbieter A oder Anbieter B – wer ist besser für Wartungsverträge?',
  'Welche Firma hilft bei der Umstellung auf eine klimafreundliche Heizung im Betrieb?',
  'Wer prüft Brandschutzklappen und Lüftungsanlagen nach Vorschrift?',
  'Welcher Dienstleister eignet sich für die Haustechnik von Arztpraxen und Laboren?',
  'Wer bietet Gebäudetechnik aus einer Hand für Neubau und Bestand?',
];

/** Anteil der Antworten mit Nennung je Marke – Nordwerk selten, Anbieter A weit vorn (wie im Beispiel auf der Startseite). */
const BRANDS = [
  { id: 'own', name: 'Nordwerk', domain: 'nordwerk-beispiel.de', isOwn: true, rate: 0.12, description: 'Gebäudetechnik, Wartung und Modernisierung für Gewerbeimmobilien in Norddeutschland' },
  { id: 'a', name: 'Anbieter A', domain: 'anbieter-a-beispiel.de', isOwn: false, rate: 0.62, description: null },
  { id: 'b', name: 'Anbieter B', domain: 'anbieter-b-beispiel.de', isOwn: false, rate: 0.41, description: null },
  { id: 'c', name: 'Anbieter C', domain: 'anbieter-c-beispiel.de', isOwn: false, rate: 0.23, description: null },
];

/**
 * Quellen, auf die sich die erfundenen Antworten stützen (Anteil der Antworten, Titel). Bewusst ohne die eigene Website und
 * mit sauberer Technik (siehe siteChecks): So steht im Beispiel die typische, starke Maßnahme vorn – der Eintrag auf dem
 * Portal, das die KIs am häufigsten zitieren (wie im Beispiel der Startseite) – und keine Technik-Kleinigkeit.
 */
const SOURCES = [
  { url: 'https://vergleichsportal-beispiel.de/gebaeudetechnik-hamburg', title: 'Gebäudetechnik in Hamburg im Vergleich', rate: 0.3 },
  { url: 'https://branchenbuch-beispiel.de/haustechnik/norddeutschland', title: 'Haustechnik-Betriebe in Norddeutschland', rate: 0.17 },
  { url: 'https://fachmagazin-beispiel.de/ratgeber/wartungsvertrag-gebaeudetechnik', title: 'Wartungsvertrag Gebäudetechnik: Worauf es ankommt', rate: 0.14 },
  { url: 'https://anbieter-a-beispiel.de/leistungen/wartung', title: 'Wartung und Service – Anbieter A', rate: 0.2 },
  { url: 'https://forum-beispiel.de/thema/erfahrungen-gebaeudetechnik', title: 'Erfahrungen mit Gebäudetechnik-Firmen', rate: 0.09 },
];

/** Startwert des Zufallsstroms – so gewählt, dass Nordwerk in 28 von 240 Antworten vorkommt (Score 12, wie im Beispiel der Startseite). */
export const SAMPLE_SEED = 240;

/** Fester Zufallsstrom (mulberry32) – der Beispielbericht sieht bei jedem Erzeugen gleich aus. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Eingabe des Beispielberichts (Standortbestimmung, 20 Fragen × 2 × 6 KI-Suchen = 240 erfundene Antworten). */
export function sampleReportInput(lang: Lang = 'de', seed = SAMPLE_SEED): ReportInput {
  const rand = rng(seed);
  const date = new Date('2026-12-01T10:00:00Z');
  const prompts: RecData['prompts'] = new Map(QUESTIONS.map((text, i) => [`q${i + 1}`, { id: `q${i + 1}`, text, topicId: null, topicName: null }]));
  const resps: RecData['resps'] = [];
  const ments: RecData['ments'] = [];
  const cits: RecData['cits'] = [];
  const runs: RunRow[] = [];
  // je KI-Suche etwas andere Neigung, die eigene Marke zu nennen (Google nennt sie hier öfter, Claude kaum)
  const ownByEngine: Record<string, number> = { chatgpt: 0.1, claude: 0.05, gemini: 0.15, perplexity: 0.1, google_aio: 0.2, google_ai_mode: 0.12 };
  for (const [pid] of prompts) {
    for (const engine of ENGINES) {
      for (let repetition = 1; repetition <= REPETITIONS; repetition++) {
        const id = `${pid}-${engine}-${repetition}`;
        resps.push({ id, promptId: pid, engine, repetition });
        runs.push({ engine, model: null, promptId: pid, repetition, status: 'done', startedAt: date, finishedAt: date });
        let position = 0;
        const named = new Set<string>();
        for (const b of [BRANDS[1], BRANDS[2], BRANDS[3], BRANDS[0]]) {
          const p = b.isOwn ? ownByEngine[engine] ?? b.rate : b.rate;
          if (rand() >= p) continue;
          named.add(b.id);
          ments.push({ responseId: id, brandId: b.id, name: b.name, position: ++position, recommended: position === 1 && rand() < 0.5, sentiment: 'neutral', snippet: null, isCompetitor: !b.isOwn });
        }
        let citPos = 0;
        for (const s of SOURCES) {
          if (rand() >= s.rate) continue;
          cits.push({ responseId: id, url: s.url, domain: new URL(s.url).hostname, title: s.title, position: ++citPos, kind: 'cited' });
        }
      }
    }
  }
  const data: RecData = {
    workspaceId: 'beispiel', collectionId: 'beispiel', at: date, lang,
    brands: BRANDS.map((b) => ({ id: b.id, name: b.name, aliases: [], domains: [b.domain], isOwn: b.isOwn, description: b.description, kind: b.isOwn ? 'provider' : null })),
    prompts, resps, ments, cits,
    // erfundener Website-Check ohne Auffälligkeiten (KI-Suchroboter erlaubt, strukturierte Daten vorhanden)
    siteChecks: [{
      domain: 'nordwerk-beispiel.de', checkedAt: date.toISOString(),
      home: { status: 200, finalUrl: 'https://nordwerk-beispiel.de/', title: 'Nordwerk – Gebäudetechnik für Gewerbeimmobilien', textChars: 4200, jsonLd: ['Organization'], hasH1: true },
      robots: { status: 200, found: true, blocked: [], allowed: ['GPTBot', 'ClaudeBot', 'Googlebot', 'OAI-SearchBot', 'ChatGPT-User', 'Claude-SearchBot', 'Claude-User', 'PerplexityBot', 'Google-Extended'] },
      llmsTxt: { status: 404, found: false },
    }],
  };
  const recs = buildCandidates(data).map((c) => ({
    key: c.key, type: c.type, title: c.title, why: c.why, steps: c.steps, impact: c.impact, effort: c.effort, priority: c.priority,
    evidence: { ...c.evidence, texts: c.texts, phrasedBy: 'rules' }, status: 'open', active: true,
  }));
  return {
    reportId: null, lang, tier: 'compact', kind: 'initial', workspaceName: 'Nordwerk', date,
    current: { data, runs, noAiAnswer: {}, collection: { id: 'beispiel', createdAt: date, startedAt: date, finishedAt: date } },
    previous: null, recs, logos: {}, guide: loadGuide(lang),
  };
}
