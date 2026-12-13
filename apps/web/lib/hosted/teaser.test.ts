import { describe, expect, it } from 'vitest';
import type { CheckProgress } from '@askmetry/core/hosted/types';
import { REPORT_SCOPE } from '@askmetry/core/hosted/config';
import { scoreVerdict } from '@askmetry/core/present';
import { agentSteps, cleanDomain, elapsedText, headCopy, headCounts, lockedCount, lockedPreview, refreshSeconds, roughScore, scoreBand, visibilityEstimate, wilsonInterval } from './teaser';

describe('roughScore', () => {
  it('rundet auf 5er-Schritte', () => {
    expect(roughScore(0.31)).toBe(30);
    expect(roughScore(0.33)).toBe(35);
    expect(roughScore(1)).toBe(100);
  });
  it('0 nur ohne Nennung, sonst mindestens 5', () => {
    expect(roughScore(0)).toBe(0);
    expect(roughScore(null)).toBe(0);
    expect(roughScore(Number.NaN)).toBe(0);
    expect(roughScore(0.01)).toBe(5);
  });
  it('klemmt Werte über 1', () => expect(roughScore(1.4)).toBe(100));
});

describe('wilsonInterval', () => {
  it('95-%-Intervall wie im Bericht', () => {
    const w = wilsonInterval(6, 24)!;
    expect(w.low).toBeCloseTo(0.12, 2);
    expect(w.high).toBeCloseTo(0.449, 2);
    expect(wilsonInterval(0, 24)!.low).toBe(0);
    expect(wilsonInterval(24, 24)!.high).toBe(1);
    expect(wilsonInterval(0, 0)).toBeNull();
  });
});

describe('visibilityEstimate (Teaser-Aussage = Kennzahl des Berichts)', () => {
  it('synera.ai-Check: 6 von 24 Antworten → ca. 25, Spanne 10–45 (Bericht danach: 12)', () => {
    expect(visibilityEstimate({ responses: 24, responsesMentioned: 6, visibility: 0.25 }, 12))
      .toEqual({ mentioned: 6, responses: 24, score: 25, reportScore: 25, range: { low: 10, high: 45 }, simulated: false });
  });
  it('ältere Summary ohne Zähler: aus visibility × responses', () => {
    expect(visibilityEstimate({ responses: 35, visibility: 0.6 }, 12)).toMatchObject({ mentioned: 21, score: 60 });
  });
  it('Wert liegt immer in der Spanne', () => {
    for (let n = 12; n <= 40; n++) for (let k = 0; k <= n; k++) {
      const e = visibilityEstimate({ responses: n, responsesMentioned: k, visibility: k / n }, 12);
      expect(e.score!).toBeGreaterThanOrEqual(e.range!.low);
      expect(e.score!).toBeLessThanOrEqual(e.range!.high);
    }
  });
  it('zu kleine Stichprobe: kein Wert, keine Spanne – nur die Zählung', () => {
    expect(visibilityEstimate({ responses: 8, responsesMentioned: 3, visibility: 0.375 }, 12)).toEqual({ mentioned: 3, responses: 8, score: null, reportScore: null, range: null, simulated: false });
  });
  it('simulierte Messung wird gekennzeichnet', () => {
    expect(visibilityEstimate({ responses: 35, responsesMentioned: 21, visibility: 0.6, simulated: true }, 12).simulated).toBe(true);
  });
});

describe('lockedCount', () => {
  it('zieht die freien Maßnahmen ab, nie negativ', () => {
    expect(lockedCount({ recommendationsTotal: 14 }, 2)).toBe(12);
    expect(lockedCount({ recommendationsTotal: 1 }, 2)).toBe(0);
    expect(lockedCount({ recommendationsTotal: 0 }, 0)).toBe(0);
  });
});

const base: CheckProgress = { stage: null, brandName: null, competitors: 0, prompts: 0, engines: [], analyzing: false, recommending: false };
const states = (steps: ReturnType<typeof agentSteps>) => Object.fromEntries(steps.map((x) => [x.key, x.state]));

describe('agentSteps (Checkliste aus echtem Zustand)', () => {
  it('Discovery: Website lesen → Marke → Wettbewerber und Fragen gleichzeitig', () => {
    expect(states(agentSteps({ status: 'discovering', progress: { ...base, stage: 'read' } }))).toMatchObject({ read: 'current', brand: 'todo', competitors: 'todo', chatgpt: 'todo', measures: 'todo' });
    expect(states(agentSteps({ status: 'discovering', progress: { ...base, stage: 'profile' } }))).toMatchObject({ read: 'done', brand: 'current', competitors: 'todo' });
    const plan = agentSteps({ status: 'discovering', progress: { ...base, stage: 'plan', brandName: 'Paylindo' } });
    expect(states(plan)).toMatchObject({ read: 'done', brand: 'done', competitors: 'current', questions: 'current', gemini: 'todo' });
    expect(plan.find((x) => x.key === 'brand')!.detail).toEqual({ kind: 'brand', name: 'Paylindo' });
  });

  it('Messung: Zähler je KI-Suche, fertige Suchen abgehakt, Auswertung danach', () => {
    const progress: CheckProgress = {
      ...base, brandName: 'Paylindo', competitors: 5, prompts: 8,
      engines: [{ engine: 'gemini', done: 8, total: 8 }, { engine: 'perplexity', done: 5, total: 8 }, { engine: 'google_aio', done: 3, total: 8 }, { engine: 'google_ai_mode', done: 0, total: 8 }, { engine: 'chatgpt', done: 1, total: 4 }],
    };
    const s = agentSteps({ status: 'measuring', progress });
    expect(states(s)).toMatchObject({ read: 'done', brand: 'done', competitors: 'done', questions: 'done', gemini: 'done', perplexity: 'current', google_aio: 'current', google_ai_mode: 'current', chatgpt: 'current', analyze: 'todo', measures: 'todo' });
    expect(s.find((x) => x.key === 'chatgpt')!.detail).toEqual({ kind: 'answered', done: 1, total: 4 });
    expect(s.find((x) => x.key === 'perplexity')!.detail).toEqual({ kind: 'answered', done: 5, total: 8 });
    // Reihenfolge der KI-Suchen in der Checkliste
    expect(s.map((x) => x.key).slice(4, 9)).toEqual(['chatgpt', 'gemini', 'perplexity', 'google_aio', 'google_ai_mode']);
    expect(s.find((x) => x.key === 'competitors')!.detail).toEqual({ kind: 'competitors', n: 5 });
    expect(s.find((x) => x.key === 'questions')!.detail).toEqual({ kind: 'questions', n: 8 });
    expect(states(agentSteps({ status: 'measuring', progress: { ...progress, analyzing: true } }))).toMatchObject({ analyze: 'current', measures: 'todo' });
    expect(states(agentSteps({ status: 'measuring', progress: { ...progress, recommending: true } }))).toMatchObject({ analyze: 'done', measures: 'current' });
  });

  it('eingereiht ohne Messung: nichts läuft vor; fertig: alles erledigt', () => {
    const q = states(agentSteps({ status: 'queued', progress: { ...base, competitors: 5, prompts: 8 } }));
    expect(Object.values(q).filter((v) => v === 'current')).toHaveLength(0);
    expect(q.questions).toBe('done');
    expect(Object.values(states(agentSteps({ status: 'ready', progress: base }))).every((v) => v === 'done')).toBe(true);
  });
});

describe('Aktualisierung und Laufzeit', () => {
  it('kurz, solange der Check läuft', () => {
    expect(refreshSeconds('discovering')).toBe(2);
    expect(refreshSeconds('measuring')).toBe(2);
    expect(refreshSeconds('ready')).toBeNull();
    expect(refreshSeconds('failed')).toBeNull();
  });
  it('m:ss', () => {
    expect(elapsedText('2026-11-05T10:00:00Z', Date.parse('2026-11-05T10:01:07Z'))).toBe('1:07');
    expect(elapsedText('2026-11-05T10:00:00Z', Date.parse('2026-11-05T09:59:00Z'))).toBe('0:00');
  });
});

describe('cleanDomain', () => {
  it('normalisiert und verwirft Unsinn', () => {
    expect(cleanDomain('https://www.Example.com/path?q')).toBe('example.com');
    expect(cleanDomain('reddit.com')).toBe('reddit.com');
    expect(cleanDomain('javascript:alert(1)')).toBeNull();
    expect(cleanDomain('localhost')).toBeNull();
  });
});

describe('scoreBand und headCopy (Rahmung der Ergebnisseite je Score)', () => {
  const est = (mentioned: number, responses: number) => visibilityEstimate({ responses, responsesMentioned: mentioned, visibility: responses ? mentioned / responses : 0 }, 12);
  it('Bänder: kein Wert, 0 Nennungen, unter 30, 30–59, ab 60', () => {
    expect(scoreBand(est(3, 8))).toBe('none'); // zu wenige Antworten für einen Wert
    expect(scoreBand(est(0, 8))).toBe('none'); // „kein Wert“ geht vor „0 Nennungen“
    expect(scoreBand(est(0, 36))).toBe('zero');
    expect(scoreBand(est(1, 36))).toBe('low');
    expect(scoreBand(est(9, 36))).toBe('low'); // 25 %
    expect(scoreBand(est(11, 36))).toBe('mid'); // 30,6 %
    expect(scoreBand(est(20, 36))).toBe('mid'); // 55,6 %
    expect(scoreBand(est(22, 36))).toBe('high'); // 61,1 %
    expect(scoreBand(est(36, 36))).toBe('high');
  });
  it('entscheidet nach dem Wert des Berichts, nicht nach dem grob gerundeten Anzeigewert', () => {
    // 10 von 36 = 27,8 %: der Check zeigt „ca. 30“, der Bericht wiese 28 aus („Selten sichtbar“) → Band unter 30
    const a = est(10, 36);
    expect(a).toMatchObject({ score: 30, reportScore: 28 });
    expect(scoreBand(a)).toBe('low');
    expect(scoreVerdict(a.reportScore!).label).toBe('Selten sichtbar');
    // 11 von 40 = 27,5 %: Anzeige 30, Bericht 28 → ebenfalls unter 30
    expect(est(11, 40)).toMatchObject({ score: 30, reportScore: 28 });
    expect(scoreBand(est(11, 40))).toBe('low');
    // 21 von 36 = 58,3 %: Anzeige „ca. 60“, Bericht 58 („Gut sichtbar“) → 30–59, nicht „ab 60“
    const b = est(21, 36);
    expect(b).toMatchObject({ score: 60, reportScore: 58 });
    expect(scoreBand(b)).toBe('mid');
    // 23 von 40 = 57,5 % → Bericht 58 → 30–59; 24 von 40 = 60 % → ab 60
    expect(scoreBand(est(23, 40))).toBe('mid');
    expect(scoreBand(est(24, 40))).toBe('high');
    // genau auf den Schwellen des Berichts (29,5 % rundet auf 30, 59,5 % auf 60)
    expect(scoreBand({ reportScore: 29, mentioned: 5 })).toBe('low');
    expect(scoreBand({ reportScore: 30, mentioned: 5 })).toBe('mid');
    expect(scoreBand({ reportScore: 59, mentioned: 5 })).toBe('mid');
    expect(scoreBand({ reportScore: 60, mentioned: 5 })).toBe('high');
    expect(scoreBand({ reportScore: null, mentioned: 5 })).toBe('none');
    expect(est(59, 200).reportScore).toBe(30); // 29,5 %
    expect(scoreBand(est(59, 200))).toBe('mid');
    expect(est(119, 200).reportScore).toBe(60); // 59,5 %
    expect(scoreBand(est(119, 200))).toBe('high');
    // Band und Urteilswort des Berichts stimmen für jede Stichprobe überein
    for (let n = 12; n <= 60; n++) for (let k = 1; k <= n; k++) {
      const e = est(k, n);
      const label = scoreVerdict(Math.round((k / n) * 100)).label;
      expect(scoreBand(e), `${k}/${n}`).toBe(label === 'Sehr präsent' ? 'high' : label === 'Gut sichtbar' ? 'mid' : 'low');
    }
  });
  it('Zahlen des Kopfs: genannt + Lücken ergeben nie mehr als alle Antworten', () => {
    expect(headCounts(est(19, 36), 17)).toEqual({ mentioned: 19, responses: 36, gaps: 17 });
    // Quellen laufen auseinander (z. B. Antworten nachträglich ausgewertet): Lücken werden gekappt
    expect(headCounts(est(19, 36), 20)).toEqual({ mentioned: 19, responses: 36, gaps: 17 });
    expect(headCounts(est(36, 36), 3)).toEqual({ mentioned: 36, responses: 36, gaps: 0 });
    expect(headCounts({ mentioned: 40, responses: 36 }, 5)).toEqual({ mentioned: 36, responses: 36, gaps: 0 });
    for (const g of [null, undefined, Number.NaN, -4]) expect(headCounts(est(5, 36), g).gaps).toBe(0);
    for (let x = 0; x <= 36; x++) for (let g = 0; g <= 40; g++) { const c = headCounts(est(x, 36), g); expect(c.mentioned + c.gaps).toBeLessThanOrEqual(c.responses); }
  });
  it('ein Signal im Kopf: 30–59 mit Lücke zeigt die Lücke statt des Urteilsworts, Ring in Akzentblau', () => {
    expect(headCopy('mid', 17)).toMatchObject({ bigLine: 'gap', accentRing: true, gapSentence: false, gapInHead: true });
    // ohne Lücke bleibt das Urteilswort – der Ring ist im Band 30–59 trotzdem blau (Grün erst ab 60)
    expect(headCopy('mid', 0)).toMatchObject({ bigLine: 'verdict', accentRing: true, gapInHead: false });
    for (const b of ['none', 'zero', 'low', 'high'] as const) expect(headCopy(b, 17)).toMatchObject({ bigLine: 'verdict', accentRing: false });
  });
  it('Lückensatz hinter „Genannt in …“ nur unter 30; ab 60 steht die Lücke gar nicht im Kopf', () => {
    expect(headCopy('low', 17)).toMatchObject({ gapSentence: true, gapInHead: true });
    expect(headCopy('low', 0)).toMatchObject({ gapSentence: false, gapInHead: false });
    for (const b of ['none', 'zero', 'high'] as const) expect(headCopy(b, 17)).toMatchObject({ gapSentence: false, gapInHead: false });
  });
  it('Überschrift 30–59: „andere vorn“ nur, wenn es eine Lücke oder einen genannten Wettbewerber gibt', () => {
    expect(headCopy('mid', 3, false).headline).toBe('mid');
    expect(headCopy('mid', 0, true).headline).toBe('mid');
    expect(headCopy('mid', 0, false).headline).toBe('midNeutral');
    for (const b of ['none', 'zero', 'low', 'high'] as const) expect(headCopy(b, 0, false).headline).toBe(b);
  });
  it('„Warum das zählt“ voll unter 60; Empfehlung ab 60 Standortbestimmung', () => {
    expect((['none', 'zero', 'low', 'mid', 'high'] as const).map((b) => headCopy(b, 3).fullWhy)).toEqual([true, true, true, true, false]);
    expect((['none', 'zero', 'low', 'mid', 'high'] as const).map((b) => headCopy(b, 3).recommended)).toEqual(['strategy', 'strategy', 'strategy', 'strategy', 'compact']);
  });
});

describe('lockedPreview (gesperrte Berichtsvorschau: nur Zahlen)', () => {
  const base = { recommendationsTotal: 5, recommendationCounts: { own_content: 2, other_sites: 2, community: 0, technical: 1 } };
  it('übrige Maßnahmen je Bereich ohne die freie, Bereiche mit 0 fehlen', () => {
    const p = lockedPreview(base, ['own_content'], REPORT_SCOPE);
    expect(p.more).toEqual({ total: 4, areas: [{ area: 'own_content', n: 1 }, { area: 'other_sites', n: 2 }, { area: 'technical', n: 1 }] });
  });
  it('keine weiteren Maßnahmen → Zeile entfällt', () => {
    expect(lockedPreview({ ...base, recommendationsTotal: 1, recommendationCounts: { own_content: 1, other_sites: 0, community: 0, technical: 0 } }, ['own_content'], REPORT_SCOPE).more).toBeNull();
    expect(lockedPreview({ ...base, recommendationsTotal: 0 }, [], REPORT_SCOPE).more).toBeNull();
  });
  it('passen Bereichszahlen nicht zur Summe, steht nur die Summe da', () => {
    expect(lockedPreview({ ...base, recommendationsTotal: 9 }, ['own_content'], REPORT_SCOPE).more).toEqual({ total: 8, areas: [] });
  });
  it('Wettbewerber und Antworten kommen aus dem Berichtsumfang (Obergrenzen), nicht aus dem Check', () => {
    const p = lockedPreview(base, [], REPORT_SCOPE);
    expect(p.competitors).toEqual({ compact: REPORT_SCOPE.compact.competitors, strategy: REPORT_SCOPE.strategy.competitors });
    expect(p.answers).toEqual({ compact: 240, strategy: 720 });
  });
  it('enthält weder Namen noch Ranglistenwerte der Wettbewerber – auch wenn die Summary sie mitbringt', () => {
    const withComps = { ...base, competitors: [{ name: 'Wettbewerber Eins', promptsMentioned: 7 }], topCompetitor: { name: 'Wettbewerber Eins', promptsMentioned: 7 }, topDomains: [{ domain: 'quelle.example', count: 9 }] };
    const json = JSON.stringify(lockedPreview(withComps, ['own_content'], REPORT_SCOPE));
    expect(json).not.toContain('Wettbewerber Eins');
    expect(json).not.toContain('quelle.example');
    expect(json).not.toContain('promptsMentioned');
  });
});
