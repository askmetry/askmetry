import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createStartThrottle, perplexity, perplexityQps, perplexityThrottle } from '../../src/engines/perplexity.ts';

const respond = (body: unknown) => vi.fn().mockResolvedValueOnce(new Response(JSON.stringify(body), { status: 200 }));
const results = [
  { id: 1, url: 'https://paylindo.de/preise', title: 'Preise', snippet: '…', source: 'web' },
  { id: 2, url: 'https://example.com/vergleich', title: 'Vergleich', snippet: '…', source: 'web' },
  { id: 3, url: 'https://www.reddit.com/r/Kartenzahlung/', title: 'Reddit', snippet: '…', source: 'web' },
];
const ctx = { country: 'DE', language: 'de' };

describe('Perplexity (Agent API)', () => {
  // Drossel je Test zurücksetzen: einzelne Aufrufe warten dann nie
  beforeEach(() => { perplexityThrottle.reset(); });
  afterEach(() => { vi.unstubAllGlobals(); });
  process.env.PERPLEXITY_API_KEY ??= 'test';

  it('fragt die Agent API mit eigenem Modell, Websuche und Land', async () => {
    const f = respond({ model: 'perplexity/sonar', output: [] });
    vi.stubGlobal('fetch', f);
    await perplexity.run('Frage', ctx);
    expect(f.mock.calls[0][0]).toBe('https://api.perplexity.ai/v1/agent');
    expect(JSON.parse(f.mock.calls[0][1].body)).toEqual({
      model: 'perplexity/sonar', input: 'Frage', tools: [{ type: 'web_search', user_location: { country: 'DE' } }],
    });
  });
  it('gibt Einstellungen weiter (Suchart, Schritte, Anweisung)', async () => {
    const f = respond({ output: [] });
    vi.stubGlobal('fetch', f);
    await perplexity.run('Frage', { ...ctx, options: { searchType: 'fast', maxSteps: 3, instructions: 'Suche im Web.' } });
    const body = JSON.parse(f.mock.calls[0][1].body);
    expect(body.tools[0].search_type).toBe('fast');
    expect(body.max_steps).toBe(3);
    expect(body.instructions).toBe('Suche im Web.');
  });
  it('liest Antwort, zitierte Quellen (Annotationen) und übrige Suchergebnisse als durchsucht', async () => {
    vi.stubGlobal('fetch', respond({
      model: 'perplexity/sonar',
      usage: { input_tokens: 5000, output_tokens: 400, cost: { total_cost: 0.0049 } },
      output: [
        { type: 'search_results', queries: ['kartenzahlung anbieter'], results },
        { type: 'message', role: 'assistant', content: [
          { type: 'output_text', text: 'Paylindo ist ', annotations: [] },
          { type: 'output_text', text: 'günstig.', annotations: [{ type: 'url_citation', url: 'https://paylindo.de/preise', title: 'Preise' }] },
        ] },
      ],
    }));
    const r = await perplexity.run('Frage', ctx);
    expect(r.answer).toBe('Paylindo ist günstig.');
    expect(r.model).toBe('perplexity/sonar');
    expect(r.costUsd).toBe(0.0049);
    expect(r.citations.map((c) => [c.url, c.kind])).toEqual([
      ['https://paylindo.de/preise', 'cited'],
      ['https://example.com/vergleich', 'searched'],
      ['https://www.reddit.com/r/Kartenzahlung/', 'searched'],
    ]);
  });
  it('ohne Annotationen: Marken [n] im Text verweisen auf die id des Suchergebnisses', async () => {
    vi.stubGlobal('fetch', respond({
      output: [
        { type: 'search_results', results },
        { type: 'message', content: [{ type: 'output_text', text: 'Gut bewertet [2][1], siehe auch [2] und [9].', annotations: [] }] },
      ],
    }));
    const r = await perplexity.run('Frage', ctx);
    expect(r.citations.map((c) => [c.url, c.kind])).toEqual([
      ['https://example.com/vergleich', 'cited'],
      ['https://paylindo.de/preise', 'cited'],
      ['https://www.reddit.com/r/Kartenzahlung/', 'searched'],
    ]);
  });
  it('mehrdeutige Nummern (mehrere Suchen): keine Zuordnung über Marken, alles durchsucht', async () => {
    vi.stubGlobal('fetch', respond({
      output: [
        { type: 'search_results', results: [results[0]] },
        { type: 'search_results', results: [{ ...results[1], id: 1 }] },
        { type: 'message', content: [{ type: 'output_text', text: 'Siehe [1].', annotations: [] }] },
      ],
    }));
    const r = await perplexity.run('Frage', ctx);
    expect(r.citations.map((c) => c.kind)).toEqual(['searched', 'searched']);
  });
  it('gescheiterter Lauf trotz 200: Fehler mit dem Text des Anbieters', async () => {
    vi.stubGlobal('fetch', respond({ status: 'failed', error: { message: 'max_steps exceeded' }, output: [] }));
    await expect(perplexity.run('Frage', ctx)).rejects.toThrow(/max_steps exceeded/);
  });
  it('ohne Suche: Antwort ohne Quellen', async () => {
    vi.stubGlobal('fetch', respond({ output: [{ type: 'message', content: [{ type: 'output_text', text: 'Antwort' }] }] }));
    const r = await perplexity.run('Frage', ctx);
    expect(r.answer).toBe('Antwort');
    expect(r.citations).toEqual([]);
  });
});

describe('Perplexity: Drossel für Anfrage-Starts', () => {
  beforeEach(() => { perplexityThrottle.reset(); });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

  it('Standard 2 Starts je Sekunde, per ASKMETRY_PERPLEXITY_QPS änderbar, 0 = aus', () => {
    vi.stubEnv('ASKMETRY_PERPLEXITY_QPS', '');
    expect(perplexityQps()).toBe(2);
    vi.stubEnv('ASKMETRY_PERPLEXITY_QPS', '0.5');
    expect(perplexityQps()).toBe(0.5);
    vi.stubEnv('ASKMETRY_PERPLEXITY_QPS', '0');
    expect(perplexityQps()).toBe(0);
    vi.stubEnv('ASKMETRY_PERPLEXITY_QPS', 'viel');
    expect(perplexityQps()).toBe(2);
    vi.stubEnv('ASKMETRY_PERPLEXITY_QPS', '-1');
    expect(perplexityQps()).toBe(2);
  });

  it('N gleichzeitige Aufrufe starten im Abstand von 1/qps (injizierte Uhr)', async () => {
    let now = 10_000;
    const sleeps: number[] = [];
    const t = createStartThrottle(() => 2, { now: () => now, sleep: async (ms) => { sleeps.push(ms); } });
    await Promise.all([t.wait(), t.wait(), t.wait(), t.wait()]);
    expect(sleeps).toEqual([500, 1000, 1500]); // der erste startet sofort
    // nach einer Pause, die länger ist als der Abstand, wartet der nächste nicht
    now += 5000;
    await t.wait();
    expect(sleeps).toHaveLength(3);
    // direkt danach wieder mit Abstand; halb verstrichene Zeit wird angerechnet
    now += 200;
    await t.wait();
    expect(sleeps[3]).toBe(300);
  });

  it('qps 0 schaltet die Drossel ab; ein geänderter Wert gilt ab dem nächsten Aufruf', async () => {
    let rate = 0;
    const sleeps: number[] = [];
    const t = createStartThrottle(() => rate, { now: () => 0, sleep: async (ms) => { sleeps.push(ms); } });
    await Promise.all([t.wait(), t.wait(), t.wait()]);
    expect(sleeps).toEqual([]);
    rate = 4;
    await Promise.all([t.wait(), t.wait(), t.wait()]);
    expect(sleeps).toEqual([250, 500]);
  });

  it('Adapter: drosselt nur die Starts – die Anfragen selbst laufen gleichzeitig', async () => {
    vi.useFakeTimers();
    vi.stubEnv('ASKMETRY_PERPLEXITY_QPS', '2');
    const starts: number[] = [];
    const t0 = Date.now();
    // jede Anfrage dauert 10 s – viel länger als der Abstand zwischen zwei Starts
    vi.stubGlobal('fetch', vi.fn(() => {
      starts.push(Date.now() - t0);
      return new Promise((resolve) => setTimeout(() => resolve(new Response(JSON.stringify({ output: [] }), { status: 200 })), 10_000));
    }));
    const ctx2 = { country: 'DE', language: 'de' };
    const done: number[] = [];
    const all = Promise.all([0, 1, 2, 3].map((i) => perplexity.run(`Frage ${i}`, ctx2).then(() => { done.push(Date.now() - t0); })));
    await vi.advanceTimersByTimeAsync(0);
    expect(starts).toEqual([0]);
    await vi.advanceTimersByTimeAsync(1500);
    // alle vier sind gestartet, obwohl noch keine fertig ist
    expect(starts).toEqual([0, 500, 1000, 1500]);
    expect(done).toEqual([]);
    await vi.advanceTimersByTimeAsync(10_000);
    await all;
    // seriell wären es 40 s; so endet die letzte 10 s nach ihrem Start
    expect(done).toEqual([10_000, 10_500, 11_000, 11_500]);
  });
});
