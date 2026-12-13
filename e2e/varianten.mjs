// Ergebnisseite in drei Score-Varianten festhalten (niedrig < 30, mittel 30–59, hoch ≥ 60), ohne die Mock-Logik zu ändern.
// Nimmt den fertigen Check des letzten Rundgangs (WT_SHOTS/ergebnis.json) und stellt für jede Variante die Nennungen der
// eigenen Marke in der Entwicklungs-Datenbank um: Nennungs-Zeilen (mention) der eigenen Marke werden entfernt bzw. ergänzt,
// die gespeicherte Summary bekommt den passenden Zähler. Die Seite berechnet „genannt in X von Y“ und die Lücken („in G
// Antworten nennen die KIs Wettbewerber, aber nicht dich“) daraus selbst – beides passt deshalb zusammen.
// Danach wird der ursprüngliche Stand wiederhergestellt – in einer Transaktion, auch bei einem Fehler und bei Strg+C/kill. Nur gegen die lokale Dev-Datenbank im Mock-Modus.
// Aufruf aus dem Repo-Root, Web-App läuft: WT_SHOTS=e2e/shots/runde-2 node e2e/varianten.mjs
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(path.resolve('package.json'));
const { chromium } = require('playwright-core');
const pg = createRequire(path.resolve('packages/db/package.json'))('pg');

const BASE = 'http://localhost:3010';
const SHOTS = process.env.WT_SHOTS ?? path.resolve('e2e/shots/rundgang');
const token = process.env.WT_TOKEN ?? JSON.parse(fs.readFileSync(path.join(SHOTS, 'ergebnis.json'), 'utf8')).token;
/** Ziel: so viele Antworten nennen die eigene Marke (von allen ausgewerteten) */
const VARIANTS = [['niedrig', 0.14], ['mittel', 0.5], ['hoch', 0.72]];

const db = new pg.Client({ connectionString: 'postgres://askmetry:askmetry@localhost:5433/askmetry' });
const q = async (text, params = []) => (await db.query(text, params)).rows;
/** Mehrere Schreibzugriffe ganz oder gar nicht (kein halb umgestellter Stand, auch nicht bei Abbruch mittendrin). */
async function inTransaction(fn) {
  await db.query('begin');
  try { await fn(); await db.query('commit'); } catch (e) { await db.query('rollback').catch(() => {}); throw e; }
}

let browser = null;
let original = null;   // ursprüngliche Nennungs-Zeilen der eigenen Marke
let check = null, own = null, responses = [];
let restored = false, closed = false;

/** Ursprünglichen Stand wiederherstellen – in einer Transaktion, höchstens einmal. */
async function restore() {
  if (restored || !original) return;
  restored = true;
  await inTransaction(async () => {
    await q('delete from mention where brand_id = $1 and response_id = any($2)', [own.id, responses]);
    for (const m of original) {
      await q('insert into mention (id, response_id, workspace_id, brand_id, name, position, sentiment, recommended, snippet, is_competitor) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
        [m.id, m.response_id, m.workspace_id, m.brand_id, m.name, m.position, m.sentiment, m.recommended, m.snippet, m.is_competitor]);
    }
    await q('update check_request set summary = $2 where token = $1', [token, JSON.stringify(check.summary)]);
  });
}
/** Aufräumen in jedem Fall: Stand wiederherstellen, dann Browser und Datenbank schließen. */
async function cleanup() {
  if (closed) return;
  closed = true;
  try { await restore(); } catch (e) { console.error(`✗ Wiederherstellen fehlgeschlagen: ${e.message} – Check ${token} von Hand prüfen`); process.exitCode = 1; }
  await browser?.close().catch(() => {});
  await db.end().catch(() => {});
}
// Strg+C / kill: erst wiederherstellen, dann beenden
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { console.error(`\n${sig} – stelle den ursprünglichen Stand wieder her …`); cleanup().finally(() => process.exit(130)); });

const out = [];
try {
  await db.connect();
  [check] = await q('select id, workspace_id, collection_id, summary from check_request where token = $1', [token]);
  if (!check?.summary || !check.collection_id) throw new Error('Kein fertiger Check zum Token gefunden');
  if (!check.summary.simulated) throw new Error('Nur für simulierte Checks (Mock-Modus) – echte Messdaten werden nicht angefasst');
  [own] = await q('select id, name from brand where workspace_id = $1 and is_own', [check.workspace_id]);
  responses = (await q(`select r.id from response r join run ru on ru.id = r.run_id where ru.collection_id = $1 and r.answer <> '' and r.analyzed order by r.created_at, r.id`, [check.collection_id])).map((r) => r.id);
  original = await q('select * from mention where brand_id = $1 and response_id = any($2)', [own.id, responses]);

  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2, locale: 'de-DE' });
  await context.addCookies([{ name: 'askmetry_locale', value: 'de', url: BASE }]);
  const page = await context.newPage();
  const namedNow = new Set(original.map((m) => m.response_id));
  for (const [name, share] of VARIANTS) {
    const target = Math.round(responses.length * share);
    // zuerst die Antworten behalten, die die Marke heute schon nennen; dann auffüllen bzw. kürzen (feste Reihenfolge)
    const ordered = [...responses.filter((id) => namedNow.has(id)), ...responses.filter((id) => !namedNow.has(id))];
    const keep = new Set(ordered.slice(0, target));
    await inTransaction(async () => {
      await q('delete from mention where brand_id = $1 and response_id = any($2)', [own.id, responses]);
      for (const id of keep) {
        const m = original.find((x) => x.response_id === id);
        await q('insert into mention (response_id, workspace_id, brand_id, name, position, sentiment, recommended, snippet, is_competitor) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)',
          [id, check.workspace_id, own.id, own.name, m?.position ?? 1, m?.sentiment ?? 'neutral', m?.recommended ?? false, m?.snippet ?? null, null]);
      }
      await q('update check_request set summary = $2 where token = $1', [token, JSON.stringify({ ...check.summary, responsesMentioned: keep.size, visibility: keep.size / responses.length })]);
    });
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`${BASE}/check/${token}`, { waitUntil: 'networkidle' });
    await page.addStyleTag({ content: 'nextjs-portal{display:none!important}' });
    const text = async (sel) => (await page.locator(sel).count()) ? (await page.locator(sel).first().innerText()).replace(/\s+/g, ' ') : null;
    out.push({
      variante: name, band: await page.locator('[data-testid="check-ready"]').getAttribute('data-band'), genannt: `${keep.size} von ${responses.length}`,
      ueberschrift: await text('h1'), grosseZeile: await text('[data-testid="teaser-big-line"]'), satz: await text('[data-testid="teaser-named"]'),
      befundeUnterzeile: await text('[data-testid="check-findings"] > p'), warum: await page.locator('[data-testid="check-why"]').getAttribute('data-variant'),
      empfohlen: await page.locator('article[data-recommended]').getAttribute('data-tier'),
    });
    const h = await page.evaluate(() => document.documentElement.scrollHeight);
    await page.setViewportSize({ width: 1280, height: Math.min(h, 15000) });
    await page.evaluate(() => document.querySelectorAll('img[loading="lazy"]').forEach((i) => i.setAttribute('loading', 'eager')));
    await page.waitForFunction(() => [...document.images].every((i) => i.complete), null, { timeout: 10_000 }).catch(() => {});
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(SHOTS, `variante-${name}.jpg`), type: 'jpeg', quality: 82 });
  }
  console.log(JSON.stringify(out, null, 2));
} catch (e) {
  console.error(`✗ ${e.message}`);
  process.exitCode = 1;
} finally {
  await cleanup();
}
