// Beispielbericht der Website erzeugen (erfundene Marke „Nordwerk“, erfundene Zahlen – siehe src/sample.ts):
//   pnpm --filter @askmetry/report sample
// Schreibt nach apps/web/public/beispiel/:
//   standortbestimmung-beispiel.pdf   – jede Seite trägt den Vermerk „Beispiel · erfundene Marke und Zahlen“
//   seite-uebersicht.jpg, seite-vergleich.jpg, seite-massnahme.jpg   – der bedruckte obere Teil (55 %) von drei Seiten,
//                                                                       je 600 px breit (macOS: swift + PDFKit)
// Braucht keine Datenbank und keine API-Schlüssel. Auf anderen Systemen als macOS entsteht nur das PDF (Hinweis in der Ausgabe);
// die Bilder dann mit einem beliebigen PDF-Rasterizer in 600 px Breite aus denselben Seiten erzeugen.
// ASKMETRY_HOSTED=1 setzt das Skript selbst: Deckblatt und Fußzeilen wie in der gehosteten Version.
import { spawnSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

process.env.ASKMETRY_HOSTED = '1';
const { buildReportModel, renderModelPdf, sampleReportInput, SAMPLE_MARK } = await import('../src/index.ts');

const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(here, '../../../apps/web/public/beispiel');
const pdfPath = path.join(outDir, 'standortbestimmung-beispiel.pdf');
/** Bild → Überschrift der Seite, die es zeigt (erste Seite mit diesem Text) */
const PAGES: Record<string, string> = {
  'seite-uebersicht': 'So steht Nordwerk in KI-Suchen da',
  'seite-vergleich': 'So antwortet jede KI-Suche',
  'seite-massnahme': 'Was dich nach vorn bringt',
};
const WIDTH = 600;
/** nur der obere Teil der Seite – größerer Text bei gleicher Breite (apps/web SAMPLE_PAGE_SIZE muss zum Ergebnis passen) */
const UPPER_PART = 0.55;

const model = buildReportModel(sampleReportInput('de'));
const pdf = await renderModelPdf(model, { mark: SAMPLE_MARK.de });
await mkdir(outDir, { recursive: true });
await writeFile(pdfPath, pdf);
console.log(`${pdfPath} (${Math.round(pdf.length / 1024)} KB) – ${model.brand.name}, Score ${model.score}, ${model.scope.responses} Antworten, ${model.recs.length} Maßnahmen`);
console.log(`Die 3 wichtigsten Maßnahmen: ${model.topRecs.map((r, i) => `${i + 1}. ${r.title} (${r.categoryLabel})`).join(' · ')}`);

if (process.platform !== 'darwin') {
  console.log('Seitenbilder nicht erzeugt (nur macOS: swift + PDFKit). Bitte je 600 px breit aus dem PDF rastern.');
} else {
  const r = spawnSync('swift', [path.join(here, 'pdf-pages.swift'), pdfPath, outDir, String(WIDTH), String(UPPER_PART), ...Object.entries(PAGES).map(([name, needle]) => `${name}=${needle}`)], { stdio: 'inherit' });
  if (r.status !== 0) { console.error('Seitenbilder konnten nicht erzeugt werden.'); process.exitCode = 1; }
}
