// Sichtbarkeitsaussage des Schnell-Checks (rein, ohne DB): grober Wert mit Spanne, Score-Band und die daraus abgeleitete
// Überschrift. Eine Stelle für Web (Ergebnisseite) und Mails (Fertig-Mail), damit beide dasselbe sagen.
import { scoreLevel } from '../recommend/present.ts';
import type { CheckSummary } from './types.ts';

/**
 * Grober Sichtbarkeitswert (0–100) aus einer kleinen Stichprobe: auf 5er-Schritte gerundet,
 * damit niemand eine Genauigkeit liest, die 25–35 Antworten nicht hergeben. Ganz ohne Nennung bleibt es 0,
 * mit mindestens einer Nennung nie 0 (sonst widerspräche die Zahl dem Satz „in 1 von 10 Fragen genannt“).
 */
export function roughScore(visibility: number | null | undefined): number {
  if (visibility === null || visibility === undefined || !Number.isFinite(visibility) || visibility <= 0) return 0;
  const v = Math.min(1, visibility);
  return Math.max(5, Math.round((v * 100) / 5) * 5);
}

/** 95-%-Wilson-Intervall für k von n (wie im Bericht, packages/report wilson) – null ohne Antworten. */
export function wilsonInterval(k: number, n: number, z = 1.96): { low: number; high: number } | null {
  if (!(n > 0) || k < 0) return null;
  const p = Math.min(1, k / n);
  const z2 = z * z;
  const d = 1 + z2 / n;
  const center = (p + z2 / (2 * n)) / d;
  const margin = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / d;
  return { low: Math.max(0, center - margin), high: Math.min(1, center + margin) };
}

export interface VisibilityEstimate {
  /** Antworten mit Nennung / ausgewertete Antworten – dieselbe Kennzahl wie der Score im Bericht */
  mentioned: number;
  responses: number;
  /** grober Wert (5er-Schritte) und Spanne (nach außen auf 5er gerundet); null = Stichprobe zu klein für einen Wert */
  score: number | null;
  /**
   * Derselbe Wert, den der Bericht aus diesen Antworten als Score ausweisen würde (Anteil × 100, kaufmännisch gerundet);
   * null wie `score`. Nach ihm richten sich Band und Urteilswort – nicht nach dem grob gerundeten Anzeigewert.
   */
  reportScore: number | null;
  range: { low: number; high: number } | null;
  simulated: boolean;
}

/**
 * Sichtbarkeitsaussage des Teasers. Gleiche Kennzahl wie der Bericht (Anteil der KI-Antworten mit Nennung), aber
 * mit Spanne statt Scheingenauigkeit; unter `minResponses` Antworten gar kein Wert.
 * Ältere Summaries ohne `responsesMentioned`: Zähler aus visibility × responses.
 */
export function visibilityEstimate(
  s: Pick<CheckSummary, 'responses' | 'visibility' | 'responsesMentioned' | 'simulated'>,
  minResponses: number,
): VisibilityEstimate {
  const responses = Math.max(0, s.responses ?? 0);
  const mentioned = Math.min(responses, Math.max(0, s.responsesMentioned ?? Math.round((s.visibility ?? 0) * responses)));
  const w = responses >= Math.max(1, minResponses) ? wilsonInterval(mentioned, responses) : null;
  return {
    mentioned, responses, simulated: !!s.simulated,
    score: w ? roughScore(mentioned / responses) : null,
    reportScore: w ? Math.round((mentioned / responses) * 100) : null,
    range: w ? { low: Math.floor((w.low * 100) / 5) * 5, high: Math.ceil((w.high * 100) / 5) * 5 } : null,
  };
}

/**
 * Rahmung je Score (Überschrift, Satz darunter, „Warum das zählt“, empfohlener Bericht):
 * none = Stichprobe zu klein für einen Wert · zero = keine einzige Nennung · low = unter 30 · mid = 30–59 · high = ab 60.
 * Die Schwellen kommen aus scoreLevel (dieselben wie das Urteil „Kaum/Selten/Gut sichtbar/Sehr präsent“), entschieden wird
 * nach `reportScore` – dem Wert, den auch der Bericht für sein Urteil nimmt. Der Check zeigt daneben nur einen auf 5er
 * gerundeten Wert („ca. 30“); nach dem zu entscheiden, hieße: 10 von 36 Antworten (27,8 %) wären im Check „30–59“, im
 * Bericht aber „Selten sichtbar“. So nennen Check und Bericht für dieselben Daten nie verschiedene Stufen.
 */
export type ScoreBand = 'none' | 'zero' | 'low' | 'mid' | 'high';

export function scoreBand(est: Pick<VisibilityEstimate, 'reportScore' | 'mentioned'>): ScoreBand {
  if (est.reportScore === null) return 'none';
  if (est.mentioned === 0) return 'zero';
  const level = scoreLevel(est.reportScore);
  return level <= 1 ? 'low' : level === 2 ? 'mid' : 'high';
}

/**
 * Überschrift zum Band. Im Band 30–59 heißt sie „… wird genannt – aber oft sind andere vorn“ nur, wenn die Daten das
 * hergeben (mindestens eine Antwort mit Wettbewerbern ohne die Marke, oder ein genannter Wettbewerber); sonst neutral.
 */
export type HeadlineKey = ScoreBand | 'midNeutral';

export function headlineKey(band: ScoreBand, gapAnswers: number, hasTopCompetitor: boolean): HeadlineKey {
  return band === 'mid' && !(gapAnswers > 0) && !hasTopCompetitor ? 'midNeutral' : band;
}
