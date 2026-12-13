// Perplexity: Agent API + web_search (Nachfolger der Sonar-Chat-Completions, deren Unterstützung am 27.09.2026 endete)
import { EngineError } from '../errors.ts';
import { costFromUsage } from '../pricing.ts';
import type { Engine, EngineCitation } from '../types.ts';
import { mergeCitedAndSearched, postJson } from '../util.ts';

type Options = {
  model?: string;
  /** 'web' (Standard, 2,50 $/1.000) oder 'fast' (1 $/1.000) */
  searchType?: 'web' | 'fast';
  maxSteps?: number;
  instructions?: string;
};

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Drossel für Anfrage-STARTS: Zwischen zwei Starts liegt mindestens 1/qps Sekunden, egal wie viele Abfragen parallel
 * laufen. Gewartet wird nur vor dem Start – die Anfragen selbst laufen danach gleichzeitig (keine Warteschlange
 * ganzer Anfragen). `qps` wird bei jedem Aufruf gelesen; 0 oder weniger = keine Drossel. Uhr injizierbar für Tests.
 */
export function createStartThrottle(qps: () => number, clock: { now: () => number; sleep: (ms: number) => Promise<void> } = { now: () => Date.now(), sleep }) {
  let nextStart = 0;
  return {
    async wait(): Promise<void> {
      const rate = qps();
      if (!(rate > 0)) return;
      const now = clock.now();
      const at = Math.max(now, nextStart);
      // Platz sofort (synchron) vergeben – gleichzeitige Aufrufer bekommen aufeinanderfolgende Startzeiten
      nextStart = at + 1000 / rate;
      if (at > now) await clock.sleep(at - now);
    },
    reset() { nextStart = 0; },
  };
}

/** Starts je Sekunde: env ASKMETRY_PERPLEXITY_QPS, Standard 2 (0 = Drossel aus). */
export function perplexityQps(): number {
  const raw = process.env.ASKMETRY_PERPLEXITY_QPS?.trim();
  const v = Number(raw);
  return raw && Number.isFinite(v) && v >= 0 ? v : 2;
}

// Perplexity lässt auf diesem Konto nur ~3 Anfragen/Sekunde zu – unabhängig davon, wie viele gleichzeitig laufen.
// Eine Drossel für den ganzen Prozess (alle Messungen im Worker teilen sie sich), mit Abstand zur Grenze.
export const perplexityThrottle = createStartThrottle(perplexityQps);

export const perplexity: Engine = {
  key: 'perplexity',
  provider: 'perplexity',
  enabled: () => !!process.env.PERPLEXITY_API_KEY,
  async run(prompt, ctx) {
    const o = (ctx.options ?? {}) as Options;
    // Perplexitys eigenes Modell. Die Agent API bietet auch Fremdmodelle (openai/…, anthropic/…) –
    // die würden aber nicht messen, was Perplexity antwortet.
    const model = o.model ?? 'perplexity/sonar';
    await perplexityThrottle.wait();
    const raw = await postJson(
      'https://api.perplexity.ai/v1/agent',
      {
        model,
        input: prompt,
        // Die Websuche ist ein Werkzeug; ohne sie antwortet das Modell ohne Quellen
        tools: [{
          type: 'web_search',
          user_location: { country: ctx.country },
          ...(o.searchType && { search_type: o.searchType }),
        }],
        ...(o.maxSteps && { max_steps: o.maxSteps }),
        ...(o.instructions && { instructions: o.instructions }),
      },
      { authorization: `Bearer ${process.env.PERPLEXITY_API_KEY}` },
    );
    // 200 mit gescheitertem Lauf: Fehlertext des Anbieters weitergeben statt „leere Antwort“
    if (raw.status === 'failed' || raw.error) {
      throw new EngineError(`Perplexity: ${JSON.stringify(raw.error ?? raw.status).slice(0, 300)}`, { retryable: false });
    }
    let answer = '';
    let ambiguousIds = false;
    const cited: EngineCitation[] = [];
    const searched: EngineCitation[] = [];
    const byId = new Map<number, EngineCitation>();
    for (const item of raw.output ?? []) {
      if (item.type === 'search_results') {
        for (const r of item.results ?? []) {
          if (!r?.url) continue;
          const c: EngineCitation = { url: r.url, title: r.title ?? null, kind: 'searched' };
          searched.push(c);
          if (typeof r.id !== 'number') continue;
          // gleiche Nummer für verschiedene Seiten (mehrere Suchen): Marken wären nicht eindeutig
          if (byId.has(r.id) && byId.get(r.id)!.url !== r.url) ambiguousIds = true;
          byId.set(r.id, c);
        }
      } else if (item.type === 'fetch_url_results') {
        for (const r of item.contents ?? []) if (r?.url) searched.push({ url: r.url, title: r.title ?? null, kind: 'searched' });
      } else if (item.type === 'message') {
        for (const part of item.content ?? []) {
          if (part.type !== 'output_text') continue;
          answer += part.text ?? '';
          for (const a of part.annotations ?? []) {
            if (a.type === 'url_citation' && a.url) cited.push({ url: a.url, title: a.title ?? null, kind: 'cited' });
          }
        }
      }
    }
    // Ohne Annotationen stehen die Belege als Marken [1][3] im Text; die Nummer ist die id des Suchergebnisses.
    // Sind die Nummern nicht eindeutig, bleibt alles „durchsucht“ – lieber keine als eine falsche Quelle.
    if (!cited.length && !ambiguousIds) {
      for (const m of answer.matchAll(/\[(\d+)\]/g)) {
        const hit = byId.get(Number(m[1]));
        if (hit) cited.push({ ...hit, kind: 'cited' });
      }
    }
    const served = raw.model ?? model;
    const usage = raw.usage ?? null;
    return {
      engine: 'perplexity', model: served, answer, citations: mergeCitedAndSearched(cited, searched), noAiAnswer: false,
      usage, costUsd: costFromUsage({ engine: 'perplexity', model: served, usage }), raw,
    };
  },
};
