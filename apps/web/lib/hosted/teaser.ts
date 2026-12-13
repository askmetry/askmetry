// Reine Darstellungslogik des Schnell-Check-Teasers (ohne DB, testbar). Zahlen kommen nur aus CheckSummary – nichts wird erfunden.
import type { RecCategory } from '@askmetry/core/present';
import { headlineKey, type HeadlineKey, type ScoreBand, type VisibilityEstimate } from '@askmetry/core/hosted/estimate';
import type { ReportTier } from '@askmetry/core/hosted/config';
import type { CheckProgress, CheckStatus, CheckSummary, RecArea } from '@askmetry/core/hosted/types';

/** Teaser-Bereiche in der Reihenfolge der Maßnahmen-Seite und ihre Kategorie (Icon/Farbe/Label aus present.ts). */
export const AREA_ORDER: readonly RecArea[] = ['own_content', 'other_sites', 'community', 'technical'];
export const AREA_CATEGORY: Record<RecArea, RecCategory> = {
  own_content: 'content', other_sites: 'offsite', community: 'community', technical: 'technical',
};

// Wert, Spanne, Score-Band und Überschrift liegen im Kern (auch die Fertig-Mail nutzt sie)
export { headlineKey, roughScore, scoreBand, visibilityEstimate, wilsonInterval, type HeadlineKey, type ScoreBand, type VisibilityEstimate } from '@askmetry/core/hosted/estimate';

/** Zahl der gesperrten Maßnahmen: alle außer den frei gezeigten (nie negativ). */
export function lockedCount(summary: Pick<CheckSummary, 'recommendationsTotal'>, freeShown: number): number {
  return Math.max(0, (summary.recommendationsTotal ?? 0) - Math.max(0, freeShown));
}

/**
 * Was der Kopf der Ergebnisseite zeigt (die Texte selbst stehen in i18n check.teaser). Ziel: ein Signal statt zwei –
 * im Band 30–59 mit Lücken steht neben dem Ring nicht „Gut sichtbar“, sondern die Lücke, und der Ring ist blau statt grün.
 */
export interface HeadCopy {
  band: ScoreBand;
  /** Überschrift (im Band 30–59 ohne Lücke und ohne genannten Wettbewerber die neutrale Fassung) */
  headline: HeadlineKey;
  /** große Zeile neben dem Ring: `gap` = „In {G} von {Y} Antworten fehlst du.“ (30–59 mit Lücke), sonst das Urteilswort */
  bigLine: 'gap' | 'verdict';
  /** Ring und Punkt in Akzentblau (Band 30–59); sonst die Ampelfarbe des Urteils – Grün erst ab 60 */
  accentRing: boolean;
  /** „In {G} Antworten nennen die KIs Wettbewerber, aber nicht dich.“ hinter „Genannt in …“ (unter 30 mit Lücke) */
  gapSentence: boolean;
  /** die Lücke steht schon im Kopf (große Zeile oder Satz) → die Unterzeile der Befunde entfällt */
  gapInHead: boolean;
  /** „Warum das zählt“ mit Kacheln (sonst eine Zeile) */
  fullWhy: boolean;
  /** empfohlener Bericht: ab 60 die Standortbestimmung (absichern), sonst der Strategiebericht */
  recommended: ReportTier;
}

export function headCopy(band: ScoreBand, gapAnswers: number, hasTopCompetitor = false): HeadCopy {
  const gaps = gapAnswers > 0;
  const bigLine = band === 'mid' && gaps ? 'gap' : 'verdict';
  const gapSentence = band === 'low' && gaps;
  return {
    band,
    headline: headlineKey(band, gapAnswers, hasTopCompetitor),
    bigLine,
    accentRing: band === 'mid',
    gapSentence,
    gapInHead: gapSentence || bigLine === 'gap',
    fullWhy: band !== 'high',
    recommended: band === 'high' ? 'compact' : 'strategy',
  };
}

/**
 * Zahlen des Kopfs aus einer Basis: Y = ausgewertete Antworten, X = davon mit Nennung (Summary), G = davon mit Wettbewerbern,
 * aber ohne die Marke (Befunde). Summary und Befunde zählen dieselben Antworten (ausgewertet, mit Text – auch „keine
 * KI-Antwort“-Zeilen nur, wenn sie Text tragen), X und G sind also disjunkt. Die Kappung sichert X + G ≤ Y auch dann, wenn
 * beide Quellen einmal auseinanderlaufen (z. B. Summary eines älteren Checks, Antworten inzwischen nachausgewertet).
 */
export function headCounts(est: Pick<VisibilityEstimate, 'mentioned' | 'responses'>, gapAnswers: number | null | undefined): { mentioned: number; responses: number; gaps: number } {
  const responses = Math.max(0, est.responses);
  const mentioned = Math.min(responses, Math.max(0, est.mentioned));
  const g = Number.isFinite(gapAnswers) ? Math.max(0, Math.round(gapAnswers as number)) : 0;
  return { mentioned, responses, gaps: Math.min(g, responses - mentioned) };
}

/** Zeilen der gesperrten Berichtsvorschau – ausschließlich Zahlen aus der Summary und dem Berichtsumfang, nie Titel, Texte oder Ranglistenwerte. */
export interface LockedPreview {
  /** übrige Maßnahmen: Gesamtzahl und Zahl je Bereich (ohne die frei gezeigten, Bereiche mit 0 fehlen); null = keine weiteren */
  more: { total: number; areas: { area: RecArea; n: number }[] } | null;
  /** so viele Wettbewerber vergleicht ein Bericht höchstens (aus dem Berichtsumfang, keine Zahl aus dem Check) */
  competitors: Record<ReportTier, number>;
  /** Antworten je Bericht höchstens (Fragen × Wiederholungen × KI-Suchen; nicht jede Abfrage liefert eine Antwort) */
  answers: Record<ReportTier, number>;
}

export function lockedPreview(
  s: Pick<CheckSummary, 'recommendationsTotal' | 'recommendationCounts'>,
  freeAreas: readonly RecArea[],
  scope: Record<ReportTier, { prompts: number; competitors: number; repetitions: number; engines: readonly string[] }>,
): LockedPreview {
  const total = lockedCount(s, freeAreas.length);
  const left: Record<string, number> = { ...(s.recommendationCounts ?? {}) };
  for (const a of freeAreas) left[a] = Math.max(0, (left[a] ?? 0) - 1);
  const areas = AREA_ORDER.map((area) => ({ area, n: Math.max(0, Math.round(left[area] ?? 0)) })).filter((x) => x.n > 0);
  const answers = (t: ReportTier) => scope[t].prompts * scope[t].repetitions * scope[t].engines.length;
  return {
    // Bereichszahlen nur zeigen, wenn sie zur Gesamtzahl passen (ältere Summaries) – sonst nur die Summe
    more: total > 0 ? { total, areas: areas.reduce((n, x) => n + x.n, 0) === total ? areas : [] } : null,
    competitors: { compact: scope.compact.competitors, strategy: scope.strategy.competitors },
    answers: { compact: answers('compact'), strategy: answers('strategy') },
  };
}

export type AgentStepKey = 'read' | 'brand' | 'competitors' | 'questions' | 'chatgpt' | 'gemini' | 'perplexity' | 'google_aio' | 'google_ai_mode' | 'analyze' | 'measures';
export type AgentStepState = 'done' | 'current' | 'todo';
export type AgentStepDetail =
  | { kind: 'brand'; name: string }
  | { kind: 'competitors'; n: number }
  | { kind: 'questions'; n: number }
  | { kind: 'answered'; done: number; total: number };
export interface AgentStep { key: AgentStepKey; state: AgentStepState; detail: AgentStepDetail | null }

/** Reihenfolge der KI-Suchen in der Checkliste (gemessen wird parallel) */
export const AGENT_ENGINES = ['chatgpt', 'gemini', 'perplexity', 'google_aio', 'google_ai_mode'] as const;

/**
 * Checkliste der Warteansicht – jeder Haken entspricht einem echten Zustand in der Datenbank:
 * Discovery-Schritt (read → profile → plan), angelegte Marken/Fragen, erledigte Runs je KI-Suche, Auswertung, Maßnahmen.
 * Wettbewerber und Fragen entstehen in einem KI-Aufruf und laufen deshalb gleichzeitig; die KI-Suchen ebenso.
 */
export function agentSteps(view: { status: CheckStatus; progress: CheckProgress }): AgentStep[] {
  const { status, progress: p } = view;
  const ready = status === 'ready';
  const discovered = status !== 'discovering';
  const measuring = status === 'measuring';
  const stage = p.stage ?? 'read';
  const st = (done: boolean, current: boolean): AgentStepState => (done ? 'done' : current ? 'current' : 'todo');
  const steps: AgentStep[] = [
    { key: 'read', state: st(discovered || stage !== 'read', !discovered), detail: null },
    { key: 'brand', state: st(discovered || stage === 'plan', stage === 'profile' && !discovered), detail: p.brandName && (discovered || stage === 'plan') ? { kind: 'brand', name: p.brandName } : null },
    { key: 'competitors', state: st(discovered, stage === 'plan'), detail: discovered && p.competitors ? { kind: 'competitors', n: p.competitors } : null },
    { key: 'questions', state: st(discovered, stage === 'plan'), detail: discovered && p.prompts ? { kind: 'questions', n: p.prompts } : null },
  ];
  for (const key of AGENT_ENGINES) {
    const e = p.engines.find((x) => x.engine === key);
    const done = ready || (!!e && e.done >= e.total);
    steps.push({ key, state: st(done, !!e && measuring), detail: e && !ready ? { kind: 'answered', done: Math.min(e.done, e.total), total: e.total } : null });
  }
  steps.push({ key: 'analyze', state: st(ready || p.recommending, p.analyzing), detail: null });
  steps.push({ key: 'measures', state: st(ready, p.recommending), detail: null });
  return steps;
}

/** Laufzeit als „m:ss“ (für „läuft seit …“). */
export function elapsedText(fromIso: string, now = Date.now()): string {
  const s = Math.max(0, Math.floor((now - new Date(fromIso).getTime()) / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Sekunden bis zum nächsten automatischen Aktualisieren (null = nicht nötig). Kurz, weil der Nutzer der Checkliste zuschaut. */
export function refreshSeconds(status: CheckStatus): number | null {
  if (status === 'discovering' || status === 'queued' || status === 'measuring') return 2;
  return null;
}

/** Domain für Anzeige und Link: ohne Protokoll/Pfad, ohne „www.“. Ungültiges → null. */
export function cleanDomain(d: string): string | null {
  const host = d.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/[/?#].*$/, '').replace(/^www\./, '');
  return /^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z0-9-]{2,}$/.test(host) ? host : null;
}
