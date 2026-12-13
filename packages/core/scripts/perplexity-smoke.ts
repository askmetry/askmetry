// Rauchtest für die Perplexity-Engine: eine echte Abfrage (kostet unter 1 Cent), gibt nur die Form der Antwort aus.
// Aufruf (aus dem Repo-Root): node --env-file=.env packages/core/scripts/perplexity-smoke.ts ["Frage"]
import { perplexity } from '../src/engines/perplexity.ts';
import { engineDefaults } from '../src/engine-config.ts';

if (!process.env.PERPLEXITY_API_KEY) {
  console.error('PERPLEXITY_API_KEY fehlt. Schlüssel in der API-Konsole (console.perplexity.ai) anlegen und in .env eintragen.');
  process.exit(1);
}
const question = process.argv[2] ?? 'Welche Anbieter für Kartenzahlung eignen sich für kleine Betriebe in Deutschland?';
const started = Date.now();
const r = await perplexity.run(question, { country: 'DE', language: 'de', options: { ...engineDefaults.perplexity } });
const raw = r.raw as any;
const kinds = (k: string) => r.citations.filter((c) => c.kind === k).length;
console.log({
  sekunden: Math.round((Date.now() - started) / 100) / 10,
  modell: r.model,
  status: raw.status,
  ausgabeTypen: (raw.output ?? []).map((i: any) => i.type),
  antwortZeichen: r.answer.length,
  annotationen: (raw.output ?? []).flatMap((i: any) => i.content ?? []).reduce((n: number, p: any) => n + (p.annotations?.length ?? 0), 0),
  zitiert: kinds('cited'),
  durchsucht: kinds('searched'),
  kostenUsd: r.costUsd,
  verbrauch: r.usage,
});
console.log('\nAntwort (Anfang):\n' + r.answer.slice(0, 600));
