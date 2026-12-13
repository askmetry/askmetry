// End-to-End-Test der gehosteten Version als Testkunde (Chrome via playwright-core, Mock-KIs, Fake-Zahlung, Mail-Outbox):
// Startseite → URL → sofort /check/<token> mit Agent-Checkliste (ohne E-Mail) → optional „per Mail benachrichtigen“ +
// bestätigen → Teaser (1 freie Maßnahme, gesperrte Berichtsvorschau, Kaufleiste) + Fertig-Mail → Registrieren (ohne Umweg
// über das Postfach) → Kaufformular → Test-Kasse → Bericht → PDF + Mail → Konto-Bestätigung nachträglich → Nachmessung
// kaufen, messen, PDF. Prüft unterwegs, dass gesperrte Inhalte (Maßnahmen, Ranglistenwerte, Quellen) nicht im Teaser-HTML stehen.
// Voraussetzung: scripts/dev-hosted.sh web UND scripts/dev-hosted.sh worker laufen (Repo-Root). Für Screenshots der
// laufenden Checkliste den Worker mit Wartezeit starten: ASKMETRY_MOCK_DELAY_MS=2500 scripts/dev-hosted.sh worker
// Aufruf (Repo-Root): node e2e/hosted-flow.mjs   ·  Umgebung: E2E_BASE, E2E_URL (zu prüfende Website), E2E_SHOTS, ASKMETRY_MAIL_OUTBOX
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const BASE = process.env.E2E_BASE ?? 'http://localhost:3010';
const SITE = process.env.E2E_URL ?? 'https://example.com';
const SHOTS = process.env.E2E_SHOTS ?? path.resolve('e2e/shots/hosted');
const OUTBOX = process.env.ASKMETRY_MAIL_OUTBOX ?? path.resolve('.mail-outbox');
fs.mkdirSync(SHOTS, { recursive: true });

const pg = createRequire(path.resolve('packages/db/package.json'))('pg');
const DB = process.env.E2E_DATABASE_URL ?? 'postgres://askmetry:askmetry@localhost:5433/askmetry';
async function sql(text, params = []) {
  const c = new pg.Client({ connectionString: DB });
  await c.connect();
  try { return (await c.query(text, params)).rows; } finally { await c.end(); }
}

const stamp = Date.now();
const email = `e2e-${stamp}@askmetry.test`;
const password = `E2e-${stamp}-pw!`;
const domain = new URL(SITE).hostname.replace(/^www\./, '');
let step = 0;
const ok = (m) => console.log(`✓ ${m}`);
const fail = (m) => { throw new Error(m); };
const shot = (page, name) => page.screenshot({ path: path.join(SHOTS, `${String(++step).padStart(2, '0')}-${name}.png`), fullPage: true });

/** Neueste Mail an `to`, deren Betreff/Link passt (wartet bis zu `ms`). */
async function waitMail(to, test, ms = 60_000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (fs.existsSync(OUTBOX)) {
      const files = fs.readdirSync(OUTBOX).filter((f) => f.endsWith('.json')).sort().reverse();
      for (const f of files) {
        const m = JSON.parse(fs.readFileSync(path.join(OUTBOX, f), 'utf8'));
        const rcpt = Array.isArray(m.to) ? m.to.join(',') : String(m.to);
        if (rcpt.includes(to) && test(m)) return m;
      }
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  fail(`Keine passende Mail an ${to} innerhalb ${ms / 1000}s`);
}
const linkWith = (m, part) => m.links.find((l) => l.includes(part)) ?? fail(`Link mit ${part} fehlt in Mail „${m.subject}“`);
const local = (u) => { const x = new URL(u); return `${BASE}${x.pathname}${x.search}`; };

/** Seite neu laden, bis `cond()` stimmt (Status-Seiten mit Auto-Refresh). */
async function until(page, cond, ms, what) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (await cond()) return;
    await page.waitForTimeout(3000);
    await page.reload({ waitUntil: 'domcontentloaded' }).catch(() => {});
  }
  await shot(page, `timeout-${what}`);
  fail(`Zeitüberschreitung: ${what}`);
}

// Frischer Lauf: frühere Checks dieser Domain samt Check-Arbeitsbereich entfernen (sonst greift der 30-Tage-Cache)
await sql(`delete from workspace where id in (select workspace_id from check_request where domain = $1) and hosted_kind = 'check'`, [domain]);
await sql(`delete from check_request where domain = $1`, [domain]);

const browser = await chromium.launch({ channel: 'chrome', headless: true });
// E2E_IP (optional): Absender-IP des Hauptfensters (x-forwarded-for) – für wiederholte Läufe am selben Tag, wenn die
// 24-h-Grenze der Mail-Benachrichtigung je Anschluss sonst schon erreicht ist
const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'de-DE', ...(process.env.E2E_IP ? { extraHTTPHeaders: { 'x-forwarded-for': process.env.E2E_IP } } : {}) });
await context.addCookies([{ name: 'askmetry_locale', value: 'de', url: BASE }]);
const page = await context.newPage();
page.on('dialog', (d) => d.accept());
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));

try {
  // 1. Startseite + URL
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
  if (!(await page.getByText('79').first().isVisible())) fail('Preis auf der Startseite fehlt');
  await page.locator('input[name="url"]').first().fill(SITE);
  await page.locator('form:has(input[name="url"]) button[type="submit"]').first().click();
  await page.waitForURL(/\/check\/[^/]+$/, { timeout: 30_000 });
  const checkUrl = page.url();
  const token = checkUrl.split('/check/')[1];
  ok(`Check gestartet (${domain})`);
  await shot(page, 'check-start');

  // 2. Agent-Checkliste ohne E-Mail-Gate; optional per Mail benachrichtigen lassen
  await page.locator('[data-testid="agent-checklist"]').waitFor({ timeout: 15_000 });
  if (await page.locator('#check-email').count() === 0) fail('Benachrichtigungs-Feld fehlt in der Warteansicht');
  if (!(await page.locator('[data-testid="check-refresh-note"]').isVisible())) fail('Hinweis „Seite aktualisiert sich von selbst“ fehlt in der Warteansicht');
  // alle KI-Suchen des Checks stehen in der Checkliste (Reihenfolge wie AGENT_ENGINES)
  const engineSteps = await page.locator('[data-testid="agent-checklist"] li[data-step]').evaluateAll((els) => els.map((e) => e.getAttribute('data-step')).filter((s) => ['chatgpt', 'gemini', 'perplexity', 'google_aio', 'google_ai_mode'].includes(s)));
  if (engineSteps.join(',') !== 'chatgpt,gemini,perplexity,google_aio,google_ai_mode') fail(`Checkliste zeigt die KI-Suchen nicht vollständig: ${engineSteps.join(', ')}`);
  await page.locator('[data-testid="check-live"]').waitFor({ timeout: 30_000 });
  await page.locator('#check-email').fill(email);
  if (await page.locator('[data-testid="check-consent"]').isChecked()) fail('Einwilligung ist vorangekreuzt');
  await page.locator('[data-testid="check-consent"]').check();
  await page.locator('[data-testid="check-email-form"] button[type="submit"]').click();
  await page.locator('[data-testid="check-email-sent"]').waitFor({ timeout: 15_000 });
  const verifyMail = await waitMail(email, (m) => m.links.some((l) => l.includes('/bestaetigen')));
  ok(`Benachrichtigung angefordert, Bestätigungsmail: „${verifyMail.subject}“`);
  // Checkliste mitten in der Messung festhalten (läuft, sobald eine KI-Suche Antworten hat)
  const t0 = Date.now();
  let midShot = false;
  while (Date.now() - t0 < 180_000) {
    const status = (await sql(`select status from check_request where token = $1`, [token]))[0]?.status;
    if (status === 'ready') break;
    const current = await page.locator('[data-testid="agent-checklist"] li[data-state="current"]').count();
    const answered = await page.locator('[data-testid="agent-checklist"] li[data-step="gemini"] span.tabular-nums').first().textContent().catch(() => null);
    if (status === 'measuring' && current > 0 && answered && !answered.startsWith('0/')) { await shot(page, 'check-agent-messung'); midShot = true; break; }
    const discovering = await page.locator('[data-testid="agent-checklist"] li[data-step="brand"][data-state="current"], [data-testid="agent-checklist"] li[data-step="competitors"][data-state="current"]').count();
    if (discovering && step === 1) await shot(page, 'check-agent-discovery');
    await page.waitForTimeout(700);
  }
  ok(midShot ? 'Agent-Checkliste während der Messung festgehalten' : 'Messung war zu schnell für einen Zwischen-Screenshot (Worker ohne ASKMETRY_MOCK_DELAY_MS?)');
  // Der Link allein bestätigt nichts (Mail-Scanner rufen Links ab): erst der Knopf auf der Seite schließt das Double-Opt-in ab
  const confirmUrl = local(linkWith(verifyMail, '/bestaetigen'));
  const scan = await page.request.get(confirmUrl);
  if (scan.status() !== 200) fail(`Bestätigungsseite antwortet mit ${scan.status()}`);
  if ((await sql(`select email_verified_at from check_request where token = $1`, [token]))[0]?.email_verified_at) fail('Bloßes Abrufen des Bestätigungslinks hat die Adresse bestätigt');
  await page.goto(confirmUrl, { waitUntil: 'domcontentloaded' });
  await page.locator('[data-testid="check-confirm-submit"]').click();
  await page.waitForURL((u) => u.pathname === `/check/${token}` && u.searchParams.get('bestaetigt') === '1', { timeout: 15_000 });
  if (!(await sql(`select email_verified_at from check_request where token = $1`, [token]))[0]?.email_verified_at) fail('Knopf „E-Mail bestätigen“ hat die Adresse nicht bestätigt');
  ok('E-Mail bestätigt – erst per Knopf, nicht durch das Abrufen des Links (Check lief unabhängig davon weiter)');

  // 3. Teaser
  await until(page, async () => (await sql(`select status from check_request where token = $1`, [token]))[0]?.status === 'ready', 300_000, 'Teaser fertig');
  ok(`Check fertig nach ${Math.round((Date.now() - t0) / 1000)} s (Mock)`);
  await page.goto(checkUrl, { waitUntil: 'domcontentloaded' });
  await page.locator('[data-testid="buy-strategy"]').waitFor({ timeout: 30_000 });
  await shot(page, 'teaser');
  const [chk] = await sql(`select workspace_id, summary from check_request where token = $1`, [token]);
  const free = new Set(chk.summary.freeRecommendationIds);
  if (free.size !== 1) fail(`Teaser soll genau 1 freie Maßnahme zeigen, hat ${free.size}`);
  const recs = await sql(`select id, title, why from recommendation where workspace_id = $1 and active`, [chk.workspace_id]);
  const html = await page.content();
  const leaked = recs.filter((r) => !free.has(r.id) && (html.includes(r.title) || html.includes(r.why)));
  if (leaked.length) fail(`${leaked.length} gesperrte Maßnahmen im Teaser-HTML sichtbar`);
  if (![...free].every((id) => html.includes(recs.find((r) => r.id === id)?.title ?? '§§'))) fail('freie Maßnahme fehlt im Teaser');
  if (await page.locator('[data-rec]').count() !== 1) fail('Teaser zeigt nicht genau eine Maßnahmen-Karte');
  // keine echte Rangliste, keine Quellen-Liste, keine Bereichs-Tabelle (die alten Bausteine gibt es weiterhin nicht)
  if (await page.locator('[data-testid="teaser-ranking"], [data-testid="teaser-domains"], [data-testid="teaser-areas"]').count()) fail('Teaser zeigt noch Wettbewerber/Quellen/Bereiche');
  // Gesperrte Berichtsvorschau: nur Zahlen. Bewusst neu sichtbar sind die Anzahl der Maßnahmen je Bereich und der Name des
  // meistgenannten Wettbewerbers (steht ohnehin in den Befunden). Alles andere bleibt draußen:
  const sum = chk.summary;
  const previewText = await page.locator('[data-testid="teaser-locked"]').innerText();
  const previewHtml = await page.locator('[data-testid="teaser-locked"]').innerHTML();
  const top = sum.topCompetitor?.name ?? null;
  // (in der freien Maßnahme dürfen Domains stehen – sie ist vollständig frei; geprüft wird die Vorschau der gesperrten Inhalte)
  for (const d of sum.topDomains ?? []) if (previewHtml.includes(d.domain)) fail(`Quelle ${d.domain} steht in der Berichtsvorschau`);
  for (const c of sum.competitors ?? []) if (c.name !== top && previewHtml.includes(c.name)) fail(`Wettbewerber ${c.name} steht in der Berichtsvorschau`);
  // das Ranglisten-Schema trägt keine Zahlen und höchstens zwei Namen (Spitzenreiter, „Du“); die Balken sind fest abgestuft
  const schema = page.locator('[data-testid="preview-schema"]');
  const schemaText = await schema.innerText();
  if (/\d/.test(schemaText)) fail(`Ranglisten-Schema enthält Zahlen: ${schemaText}`);
  const widths = await schema.locator('span[style*="width"]').evaluateAll((els) => els.map((e) => e.style.width));
  if (widths.join(',') !== '88%,68%,48%,28%') fail(`Ranglisten-Schema hat keine festen Balken: ${widths.join(',')}`);
  if ((await schema.locator('span.font-medium, span.font-semibold').count()) > 2) fail('Ranglisten-Schema zeigt mehr als Spitzenreiter und „Du“');
  // Ranglistenwerte der Wettbewerber („bei n von m Fragen“) nur für den meistgenannten Wettbewerber im Kopf, nirgends eine Liste
  if ((await page.getByText(/bei \d+ von \d+ Fragen/).count()) > 1) fail('Mehr als ein Ranglistenwert im Teaser');
  // Kopf: ein Signal – im Band 30–59 mit Lücken steht die Lücke statt „Gut sichtbar“, kein Stichproben-Hinweis mehr im Kopf
  const band = await page.locator('[data-testid="check-ready"]').getAttribute('data-band');
  const bigKind = await page.locator('[data-testid="teaser-big-line"]').getAttribute('data-kind').catch(() => null);
  const gapN = Number((await page.locator('[data-testid="check-findings"]').getAttribute('data-kind')) === 'gaps');
  if (band === 'mid' && gapN && bigKind !== 'gap') fail('Band 30–59 mit Lücken zeigt nicht die Lücke als große Zeile');
  if (band === 'mid' && gapN && /Gut sichtbar/.test(await page.locator('#teaser-head').innerText())) fail('„Gut sichtbar“ steht noch neben der Lücke');
  if (await page.locator('[data-testid="teaser-caveat"]').count()) fail('Stichproben-Hinweis steht noch im Kopf');
  // Methode: eingeklappt (für die Entscheidung nicht nötig), aber vollständig da und per Klick bzw. Tastatur zu öffnen
  if (await page.locator('[data-testid="teaser-method"]').isVisible()) fail('Methodentext ist nicht eingeklappt');
  await page.locator('[data-testid="check-method-toggle"]').focus();
  await page.keyboard.press('Enter');
  if (!(await page.locator('[data-testid="teaser-method"]').isVisible())) fail('Methodentext lässt sich nicht per Tastatur aufklappen');
  await page.locator('[data-testid="check-method-toggle"]').click();
  // der Hinweis, dass der Bericht gründlicher misst und der Wert abweichen kann, steht offen unter den Kaufkarten – genau einmal
  if (!/jede \d+×/.test(await page.locator('[data-testid="buy-caveat"]').innerText())) fail('Hinweis auf den Berichtswert fehlt unter den Kaufkarten');
  if ((await page.getByText(/jede \d+×/).count()) !== 1) fail('Hinweis auf den Berichtswert steht nicht genau einmal auf der Seite');
  // Kaufkarten: je drei beschriftete Zeilen, das Gemeinsame einmal darunter
  if ((await page.locator('[data-testid="buy-facts"]').count()) !== 2 || (await page.locator('[data-testid="buy-facts"] dt').count()) !== 6) fail('Kaufkarten ohne die drei Vergleichszeilen');
  if (!(await page.locator('[data-testid="buy-both"] li').count())) fail('„In beiden Berichten“ fehlt unter den Kaufkarten');
  const lockedN = sum.recommendationsTotal - 1;
  if (lockedN > 0 && !previewText.includes(`${lockedN} weitere`)) fail('Berichtsvorschau nennt die Zahl der weiteren Maßnahmen nicht');
  if (!previewText.includes('bis zu 240') || !previewText.includes('bis zu 720')) fail('Berichtsvorschau nennt die Antworten je Bericht nicht („bis zu …“)');
  // Beispielbericht: drei Seitenbilder (erfundene Marke) mit Maßen, Alt-Text und Lazy Loading; PDF-Link in neuem Tab
  const sampleImgs = await page.locator('[data-testid="sample-report"] img').evaluateAll((els) => els.map((e) => ({ src: e.getAttribute('src'), w: e.getAttribute('width'), h: e.getAttribute('height'), alt: e.getAttribute('alt'), loading: e.getAttribute('loading') })));
  if (sampleImgs.length !== 3 || sampleImgs.some((i) => !i.w || !i.h || !i.alt || i.loading !== 'lazy')) fail(`Beispielseiten unvollständig: ${JSON.stringify(sampleImgs)}`);
  for (const i of sampleImgs) { const r = await page.request.get(BASE + i.src); if (r.status() !== 200 || !/image\/jpeg/.test(r.headers()['content-type'] ?? '')) fail(`Beispielseite ${i.src} nicht abrufbar`); }
  if (!(await page.locator('[data-testid="sample-report"]').innerText()).includes('Beispiel · erfundene Marke')) fail('Kennzeichnung „Beispiel · erfundene Marke“ fehlt');
  const sampleLink = page.locator('[data-testid="sample-link-preview"]');
  if ((await sampleLink.getAttribute('target')) !== '_blank') fail('Beispielbericht-Link öffnet nicht in neuem Tab');
  const samplePdf = await page.request.get(BASE + (await sampleLink.getAttribute('href')));
  if (samplePdf.status() !== 200 || (await samplePdf.body()).subarray(0, 4).toString() !== '%PDF') fail(`Beispielbericht nicht abrufbar (${samplePdf.status()})`);
  await page.request.get(BASE + (await sampleLink.getAttribute('href')));
  if ((await page.locator('[data-testid="sample-link-card"]').count()) !== 2) fail('Beispielbericht-Link fehlt an den Kaufkarten');
  if ((await page.locator('[data-preview-row]').count()) !== (lockedN > 0 ? 5 : 4)) fail('Berichtsvorschau hat nicht die erwarteten Zeilen');
  if (!(await page.locator('article[data-tier="strategy"][data-recommended]').count())) fail('Strategiebericht ist nicht als empfohlen markiert');
  if ((await page.locator('[data-testid="buy-reassurance"]').count()) !== 2) fail('Hinweis „Einmalzahlung …“ fehlt unter den Kaufknöpfen');
  if ((await page.locator('[data-testid="finding-case"]').count()) > 2) fail('Mehr als zwei Befundkarten');
  if (!(await page.locator('[data-testid="check-why"]').count())) fail('„Warum das zählt“ fehlt');
  if (!(await page.locator('[data-testid="market-source"] a[href*="bitkom.org"]').count()) && (await page.locator('[data-testid="check-why"]').getAttribute('data-variant')) === 'full') fail('Quelle der Marktzahlen fehlt');
  if (!(await page.locator('[data-testid="teaser-simulated"]').count())) fail('Kennzeichnung „Simuliert“ fehlt im Mock-Modus');
  // Adresse ist bestätigt (Warteansicht) → „Ergebnis per Mail sichern“ entfällt
  if (await page.locator('[data-testid="check-save"]').count()) fail('„Ergebnis per Mail sichern“ trotz bestätigter Adresse sichtbar');
  // abgelaufener/ungültiger Bestätigungslink wird auch auf der fertigen Seite erklärt
  await page.goto(`${checkUrl}/bestaetigen?code=falsch`, { waitUntil: 'domcontentloaded' });
  await page.locator('[data-testid="check-verify-error"]').waitFor({ timeout: 10_000 }).catch(() => fail('Fehlerhinweis zum Bestätigungslink fehlt auf der fertigen Ergebnisseite'));
  await page.goto(checkUrl, { waitUntil: 'domcontentloaded' });
  await page.locator('[data-testid="buy-strategy"]').waitFor({ timeout: 30_000 });
  ok(`Teaser: ${recs.length} Maßnahmen, 1 frei, keine gesperrten Texte, Quellen oder Ranglistenwerte im HTML, Strategiebericht empfohlen`);
  // Kaufleiste: oben verborgen, beim Scrollen sichtbar, bei den Kaufoptionen wieder weg
  const bar = page.locator('[data-testid="sticky-buy"]');
  if ((await bar.getAttribute('data-visible')) !== 'false') fail('Kaufleiste ist schon am Seitenanfang sichtbar');
  await page.locator('#t-recs').scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollBy(0, 200));
  await page.waitForFunction(() => document.querySelector('[data-testid="sticky-buy"]')?.getAttribute('data-visible') === 'true', null, { timeout: 5000 }).catch(() => fail('Kaufleiste erscheint beim Scrollen nicht'));
  await page.locator('[data-testid="sticky-buy-cta"]').click();
  await page.waitForFunction(() => document.querySelector('[data-testid="sticky-buy"]')?.getAttribute('data-visible') === 'false', null, { timeout: 5000 }).catch(() => fail('Kaufleiste verdeckt die Kaufoptionen'));
  ok('Kaufleiste: erst nach dem Kopf sichtbar, bei den Kaufoptionen ausgeblendet');
  // Handy (390 × 844): die erste Befundkarte beginnt auf dem ersten Bildschirm; die Kaufleiste ist einzeilig und verdeckt kein fokussiertes Element
  {
    const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'de-DE' });
    await phone.addCookies([{ name: 'askmetry_locale', value: 'de', url: BASE }]);
    const mp = await phone.newPage();
    await mp.goto(checkUrl, { waitUntil: 'domcontentloaded' });
    const firstCase = await mp.locator('[data-testid="finding-case"]').first().boundingBox();
    if (!firstCase || firstCase.y >= 844) fail(`Handy: erste Befundkarte beginnt erst bei ${Math.round(firstCase?.y ?? -1)} px (nicht auf dem ersten Bildschirm)`);
    const ring = await mp.locator('#teaser-head svg[role="img"]').first().boundingBox();
    if (!ring || Math.round(ring.width) !== 88) fail(`Handy: Ring ist ${Math.round(ring?.width ?? 0)} px breit statt 88`);
    if (await mp.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)) fail('Handy: Seite lässt sich waagerecht scrollen');
    await mp.locator('#t-recs').scrollIntoViewIfNeeded();
    await mp.evaluate(() => window.scrollBy(0, 300));
    await mp.waitForFunction(() => document.querySelector('[data-testid="sticky-buy"]')?.getAttribute('data-visible') === 'true', null, { timeout: 5000 }).catch(() => fail('Handy: Kaufleiste erscheint nicht'));
    const barBox = await mp.locator('[data-testid="sticky-buy"]').boundingBox();
    if (!barBox || barBox.height > 64) fail(`Handy: Kaufleiste ist ${Math.round(barBox?.height ?? 0)} px hoch (mehr als 64)`);
    const barText = mp.locator('[data-testid="sticky-buy-text"] span:visible');
    if (await barText.evaluate((el) => el.scrollWidth > el.parentElement.clientWidth + 1)) fail('Handy: Text der Kaufleiste ist abgeschnitten');
    // ein fokussiertes Element weiter unten rollt über die Leiste, nicht darunter (scroll-padding)
    const target = mp.locator('[data-testid="preview-cta"]');
    await target.focus();
    await mp.waitForTimeout(400);
    const tb = await target.boundingBox();
    const bb = await mp.locator('[data-testid="sticky-buy"]').boundingBox();
    const visible = (await mp.locator('[data-testid="sticky-buy"]').getAttribute('data-visible')) === 'true';
    if (visible && tb && bb && tb.y + tb.height > bb.y + 1) fail('Handy: Kaufleiste verdeckt das fokussierte Element');
    await phone.close();
    ok(`Handy: erste Befundkarte bei ${Math.round(firstCase.y)} px, Kaufleiste ${Math.round(barBox.height)} px hoch, nichts verdeckt`);
  }
  await page.locator('[data-testid="check-findings"]').waitFor({ timeout: 10_000 });
  const [cons] = await sql(`select marketing_consent_at is not null as ok from check_request where token = $1`, [token]);
  if (!cons?.ok) fail('Einwilligung wurde nicht gespeichert');
  // Fragen vor dem Kauf ändern: eine eigene Frage hinzufügen (vorher eine entfernen, falls schon 20)
  const ownQ = `E2E-Testfrage: Welcher Anbieter passt für ein kleines Café ${Date.now() % 10000}?`;
  const qBox = page.locator('[data-testid="question-editor"]');
  // Fragen und Themen liegen eingeklappt unter den Kaufoptionen
  if (await qBox.isVisible()) fail('Fragen-Editor ist nicht eingeklappt');
  await page.locator('[data-testid="check-questions-toggle"]').click();
  if (!(await page.locator('[data-testid="topic-editor"]').isVisible())) fail('Themen-Editor fehlt im aufgeklappten Abschnitt');
  if (await page.locator('[data-testid="question-editor-toggle"]').count()) await page.locator('[data-testid="question-editor-toggle"]').click();
  const addInput = qBox.locator('input[name="text"][required]');
  if (await addInput.count() === 0) {
    await qBox.locator('form:has(input[name="action"][value="delete"]) button').last().click();
    await page.waitForTimeout(1500);
  }
  await qBox.locator('input[name="text"][required]').fill(ownQ);
  await qBox.locator('input[name="text"][required]').press('Enter');
  await until(page, async () => ((await sql(`select prompts from check_request where token = $1`, [token]))[0]?.prompts ?? []).includes(ownQ), 15_000, 'Frage gespeichert');
  ok('Konkrete Befunde sichtbar, Einwilligung gespeichert, eigene Frage vor dem Kauf hinzugefügt');
  await shot(page, 'check-fragen');
  const readyMail = await waitMail(email, (m) => m.links.some((l) => l.includes(`/check/${token}`)) && !m.links.some((l) => l.includes('/bestaetigen')));
  if (!/\[Simuliert\]/.test(readyMail.subject) || !/in \d+ von \d+ KI-Antworten genannt/.test(readyMail.subject)) fail(`Fertig-Mail ohne Ergebnis bzw. Simuliert-Vermerk im Betreff: „${readyMail.subject}“`);
  if (recs.some((r) => !free.has(r.id) && readyMail.text.includes(r.title))) fail('Fertig-Mail nennt gesperrte Maßnahmen');
  if (!readyMail.links.some((l) => l.endsWith('#kaufen'))) fail('Fertig-Mail ohne Link zu den Berichten');
  ok(`Fertig-Mail: „${readyMail.subject}“`);

  // 4. Kauf: Registrierung ohne Umweg über das Postfach, dann Kaufformular
  await page.locator('[data-testid="buy-compact"]').click();
  // nicht angemeldet: /kaufen leitet zur Registrierung weiter (oder zeigt einen Link dorthin)
  await page.waitForURL((u) => u.pathname === '/signup', { timeout: 15_000 })
    .catch(() => page.getByRole('link', { name: /registrier|konto anlegen/i }).first().click());
  await page.waitForURL((u) => u.pathname === '/signup', { timeout: 30_000 });
  await shot(page, 'signup');
  if (await page.locator('#name').count()) fail('Registrierung fragt gehostet noch nach dem Namen');
  const productLine = await page.locator('[data-testid="signup-product"]').innerText().catch(() => '');
  if (!productLine.includes(domain) || !productLine.includes('79')) fail(`Registrierung zeigt Produkt/Preis nicht: „${productLine}“`);
  if (!(await page.locator('[data-testid="signup-steps"]').count())) fail('Schrittanzeige fehlt in der Registrierung');
  if (await page.locator('#email').inputValue() !== email) fail('E-Mail aus dem bestätigten Check ist nicht vorbelegt');
  await page.locator('#password').fill(password);
  await page.locator('form button[type="submit"]').first().click();
  // direkt weiter zum Kaufformular – kein „Bitte bestätige deine E-Mail-Adresse“ dazwischen
  await page.waitForURL((u) => u.pathname === '/kaufen', { timeout: 30_000 });
  await page.locator('[data-testid="buy-form"]').waitFor({ timeout: 30_000 });
  const sendTo = await page.locator('[data-testid="buy-email"]').innerText();
  if (!sendTo.includes(email)) fail('Kaufseite zeigt die Lieferadresse nicht');
  if (!(await page.locator('[data-testid="buy-email-unverified"]').count())) fail('Hinweis auf die Bestätigungsmail fehlt (Adresse ist unbestätigt)');
  if (!(await page.locator('[data-testid="buy-change-email"]').count())) fail('„Andere Adresse verwenden“ fehlt beim Kauf aus dem Check');
  ok('Registrierung ohne Namensfeld, Produktzeile sichtbar, direkt weiter zum Kaufformular (Adresse unbestätigt)');
  // die Bestätigungsmail geht trotzdem raus (bestätigt wird weiter unten, nach dem Kauf)
  const authMail = await waitMail(email, (m) => /verif|bestätig/i.test(m.subject) && m.links.some((l) => l.includes('/api/auth/verify-email')));
  ok(`Konto-Bestätigungsmail verschickt: „${authMail.subject}“`);
  // schon vergebene Adresse (anderer Browser, falsches Passwort): kein Konto, klarer Weg zur Anmeldung – ohne zweite Mail
  {
    const other = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'de-DE' });
    await other.addCookies([{ name: 'askmetry_locale', value: 'de', url: BASE }]);
    const p2 = await other.newPage();
    const mailsBefore = fs.readdirSync(OUTBOX).filter((f) => f.endsWith('.json')).length;
    await p2.goto(`${BASE}/signup?next=${encodeURIComponent(`/kaufen?tier=compact&check=${token}`)}`, { waitUntil: 'domcontentloaded' });
    await p2.locator('#email').fill(email);
    await p2.locator('#password').fill(`${password}-falsch`);
    await p2.locator('form button[type="submit"]').first().click();
    await p2.locator('[data-testid="signup-exists"]').waitFor({ timeout: 15_000 });
    if (!(await p2.locator('[data-testid="signup-exists"] a[href^="/login?next="]').count()) || !(await p2.locator('[data-testid="signup-exists"] a[href^="/passwort-vergessen?next="]').count())) fail('Hinweis bei vergebener Adresse ohne Links zu Anmeldung/Passwort-Reset (mit Rücksprung zum Kauf)');
    if (new URL(p2.url()).pathname !== '/signup') fail('Registrierung mit vergebener Adresse und falschem Passwort kam trotzdem weiter');
    if ((await other.cookies()).some((c) => /session_token/.test(c.name))) fail('Sitzung trotz falschem Passwort angelegt');
    if (fs.readdirSync(OUTBOX).filter((f) => f.endsWith('.json')).length !== mailsBefore) fail('Registrierung mit vergebener Adresse hat eine Mail ausgelöst');
    // mit dem richtigen Passwort: einfach angemeldet und weiter zum Kaufformular
    await p2.locator('#password').fill(password);
    await p2.locator('form button[type="submit"]').first().click();
    await p2.waitForURL((u) => u.pathname === '/kaufen', { timeout: 30_000 });
    await other.close();
    ok('Vergebene Adresse: falsches Passwort → Hinweis mit Anmelden/Zurücksetzen, richtiges Passwort → angemeldet');
    // Anmeldung mit dem noch unbestätigten Konto (anderer Browser, Seite /login): direkt weiter zum Kaufformular,
    // nicht auf „Bitte bestätige deine E-Mail-Adresse“
    if ((await sql(`select email_verified from "user" where email = $1`, [email]))[0]?.email_verified !== false) fail('Konto sollte hier noch unbestätigt sein');
    const third = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'de-DE' });
    await third.addCookies([{ name: 'askmetry_locale', value: 'de', url: BASE }]);
    const p3 = await third.newPage();
    const nextUrl = `/kaufen?tier=compact&check=${token}`;
    await p3.goto(`${BASE}/login?next=${encodeURIComponent(nextUrl)}`, { waitUntil: 'networkidle' });
    await p3.locator('#email').fill(email);
    await p3.locator('#password').fill(password);
    await p3.locator('form button[type="submit"]').first().click();
    await p3.waitForURL((u) => u.pathname === '/kaufen' || u.pathname === '/email-bestaetigen', { timeout: 30_000 });
    await p3.waitForLoadState('networkidle').catch(() => {});
    if (new URL(p3.url()).pathname !== '/kaufen' || (await p3.locator('[data-testid="verify-notice"]').count())) fail(`Anmeldung mit unbestätigtem Konto landet auf ${new URL(p3.url()).pathname} statt auf dem Kaufformular`);
    await p3.locator('[data-testid="buy-form"]').waitFor({ timeout: 15_000 });
    await third.close();
    ok('Anmeldung mit unbestätigtem Konto führt direkt zum Kaufformular');
  }
  await shot(page, 'kaufen');
  // ohne Häkchen: Browser verhindert das Absenden (required) – serverseitige Prüfung decken Unit-Tests ab
  await page.locator('input[name="b2b"]').check();
  await page.locator('input[name="terms"]').check();
  await page.locator('[data-testid="buy-form"] button[type="submit"]').click();
  await page.waitForURL(/\/kasse\//, { timeout: 30_000 });
  await shot(page, 'kasse');
  await page.locator('form:has(input[name="sessionId"]) button[type="submit"]').first().click();
  await page.waitForURL(/\/w\/[^/]+\/bericht\/[^/?]+/, { timeout: 30_000 });
  const reportUrl = page.url().split('?')[0];
  const reportId = reportUrl.split('/bericht/')[1];
  const slug = reportUrl.split('/w/')[1].split('/')[0];
  ok(`Testzahlung abgeschlossen → Bericht ${reportId}`);

  // 5. Messung startet von selbst → fertig → PDF + Mail
  await until(page, async () => ['measuring', 'ready'].includes((await sql(`select status from report where id = $1`, [reportId]))[0]?.status), 60_000, 'Messung läuft (Auto-Start)');
  const [rp] = await sql(`select r.status, exists(select 1 from prompt p where p.workspace_id = r.workspace_id and p.active and p.text = $2) as has_q from report r where r.id = $1`, [reportId, ownQ]);
  if (!rp.has_q) fail('Vor dem Kauf hinzugefügte Frage fehlt im Bericht');
  if (rp.status === 'measuring') {
    await page.goto(reportUrl, { waitUntil: 'domcontentloaded' });
    await page.locator('[data-testid="report-measuring"]').waitFor({ timeout: 15_000 }).catch(() => {});
    await shot(page, 'bericht-messung');
  }
  const [planned] = await sql(`select c.plan->'engines' as engines from report r join collection c on c.id = r.collection_id where r.id = $1`, [reportId]);
  const reportEngines = ['chatgpt', 'claude', 'gemini', 'perplexity', 'google_aio', 'google_ai_mode'];
  if (JSON.stringify(planned?.engines) !== JSON.stringify(reportEngines)) fail(`Bericht misst nicht die 6 KI-Suchen: ${JSON.stringify(planned?.engines)}`);
  ok('Messung nach der Zahlung automatisch gestartet, eigene Frage übernommen, 6 KI-Suchen inkl. Perplexity');
  await until(page, async () => (await sql(`select status from report where id = $1`, [reportId]))[0]?.status === 'ready', 600_000, 'Bericht fertig');
  await page.goto(reportUrl, { waitUntil: 'domcontentloaded' });
  await shot(page, 'bericht-fertig');
  const pdfHref = await page.locator('[data-testid="report-pdf"]').getAttribute('href');
  const pdf = await page.request.get(BASE + pdfHref);
  const buf = await pdf.body();
  if (pdf.status() !== 200 || buf.subarray(0, 4).toString() !== '%PDF') fail(`PDF-Download fehlgeschlagen (${pdf.status()})`);
  fs.writeFileSync(path.join(SHOTS, 'bericht.pdf'), buf);
  ok(`PDF heruntergeladen (${Math.round(buf.length / 1024)} KB)`);
  const reportMail = await waitMail(email, (m) => (m.attachments ?? []).some((a) => /\.pdf$/i.test(a.filename)));
  if (!/KI-Sichtbarkeit: \d+ von 100 – in \d+ von \d+ Antworten genannt\./.test(reportMail.text) || !/Fang hier an: /.test(reportMail.text) || !/\[Simuliert\]/.test(reportMail.subject)) fail('Berichtsmail ohne Ergebniszeile, erste Maßnahme oder Simuliert-Vermerk');
  ok(`Bericht-Mail mit PDF-Anhang: „${reportMail.subject}“`);
  // Kopf des Arbeitsbereichs: Logo oder Anfangsbuchstabe, nie ein leeres Feld
  await page.goto(reportUrl, { waitUntil: 'networkidle' });
  const mark = await page.locator('header .brand-mark img, header span[aria-hidden].font-semibold').first().evaluate((el) => (el.tagName === 'IMG' ? (el.complete && el.naturalWidth > 0 ? 'logo' : 'leer') : (el.textContent ?? '').trim() ? 'initiale' : 'leer')).catch(() => 'fehlt');
  if (mark === 'leer' || mark === 'fehlt') fail(`Markenfeld im Kopf des Arbeitsbereichs ist leer (${mark})`);
  // Der Bestätigungslink meldet niemanden an: in einem fremden Browser (vertippte Adresse!) bestätigt er nur
  if ((await sql(`select email_verified from "user" where email = $1`, [email]))[0]?.email_verified !== false) fail('Konto war schon vor dem Klick auf den Link bestätigt');
  {
    const stranger = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'de-DE' });
    await stranger.addCookies([{ name: 'askmetry_locale', value: 'de', url: BASE }]);
    const sp = await stranger.newPage();
    await sp.goto(local(linkWith(authMail, '/api/auth/verify-email')), { waitUntil: 'domcontentloaded' });
    await sp.locator('[data-testid="verified-notice"]').waitFor({ timeout: 15_000 }).catch(() => fail('Seite nach dem Bestätigungslink ohne Sitzung fehlt'));
    if ((await stranger.cookies()).some((c) => /session_token/.test(c.name))) fail('Bestätigungslink hat in einem fremden Browser angemeldet');
    const w = await sp.request.get(`${BASE}/w`, { maxRedirects: 0 });
    if (w.status() === 200) fail('Fremder Browser kommt nach dem Bestätigungslink in den Arbeitsbereich');
    await stranger.close();
    if ((await sql(`select email_verified from "user" where email = $1`, [email]))[0]?.email_verified !== true) fail('Bestätigungslink hat die Adresse nicht bestätigt');
    ok('Bestätigungslink bestätigt die Adresse, meldet aber niemanden an');
  }
  // wer angemeldet ist, bleibt es und landet (nach dem Kauf) bei seinen Berichten
  await page.goto(`${BASE}/email-bestaetigen?next=${encodeURIComponent(`/kaufen?tier=compact&check=${token}`)}`, { waitUntil: 'domcontentloaded' });
  await page.waitForURL((u) => u.pathname === '/w' || u.pathname.startsWith('/w/'), { timeout: 30_000 });
  ok('Angemeldeter Kunde bleibt angemeldet und landet nach der Bestätigung bei seinen Berichten');
  // Funnel-Ereignisse der neuen Strecke (serverseitig, ohne personenbezogene Daten)
  const ev = await sql(`select name, props, user_id from funnel_event where check_id = (select id from check_request where token = $1)`, [token]);
  for (const name of ['result_viewed', 'buy_click', 'signup_started', 'signup_done', 'checkout_opened', 'checkout_started', 'sample_report_opened']) if (!ev.some((e) => e.name === name)) fail(`Funnel-Ereignis ${name} fehlt`);
  // je Check höchstens einmal (Registrierung wurde zweimal geöffnet, der Beispielbericht zweimal abgerufen, die Seite mehrfach geladen)
  const count = (name, source) => ev.filter((e) => e.name === name && (!source || e.props?.source === source)).length;
  for (const [name, source] of [['result_viewed'], ['signup_started'], ['signup_done'], ['buy_click', 'card'], ['buy_click', 'bar'], ['sample_report_opened', 'preview']]) {
    if (count(name, source) !== 1) fail(`Funnel-Ereignis ${name}${source ? ` (${source})` : ''} ${count(name, source)}× statt 1×`);
  }
  if (!ev.find((e) => e.name === 'signup_done')?.user_id) fail('signup_done ohne Nutzer-ID');
  if (!ev.some((e) => e.name === 'buy_click' && e.props?.source === 'card' && e.props?.tier === 'compact')) fail('buy_click der Kaufkarte fehlt');
  if (!ev.some((e) => e.name === 'buy_click' && e.props?.source === 'bar')) fail('buy_click der Kaufleiste fehlt');
  if (!['none', 'zero', 'low', 'mid', 'high'].includes(ev.find((e) => e.name === 'result_viewed')?.props?.band)) fail('result_viewed ohne Score-Band');
  if (ev.some((e) => JSON.stringify(e.props ?? {}).includes('@'))) fail('Funnel-Ereignis enthält eine E-Mail-Adresse');
  ok('Funnel: result_viewed, buy_click (Leiste, Karte), signup_started, signup_done, sample_report_opened – je Check und Quelle genau einmal');

  // 6. Sperren im Kunden-Arbeitsbereich
  await page.goto(`${BASE}/w/${slug}`, { waitUntil: 'domcontentloaded' });
  if (await page.getByRole('button', { name: /jetzt messen/i }).count()) fail('„Jetzt messen“ ist im Kunden-Arbeitsbereich sichtbar');
  const sched = await page.request.get(`${BASE}/w/${slug}/settings/messung`, { maxRedirects: 0 });
  ok(`Kunden-Arbeitsbereich ohne „Jetzt messen“ (Messplan-Seite: HTTP ${sched.status()})`);
  await shot(page, 'arbeitsbereich');

  // 7. Nachmessung kaufen, messen, PDF
  await page.goto(`${BASE}/w/${slug}/berichte?nachmessung=${reportId}`, { waitUntil: 'domcontentloaded' });
  await shot(page, 'nachmessung-angebot');
  await page.getByRole('link', { name: /nachmessung/i }).first().click();
  await page.locator('[data-testid="buy-form"]').waitFor({ timeout: 30_000 });
  // Nachmessung gehört zum Arbeitsbereich dieses Kontos: kein „Andere Adresse verwenden“ (ein neues Konto käme nicht hinein)
  if (await page.locator('[data-testid="buy-change-email"]').count()) fail('„Andere Adresse verwenden“ wird beim Kauf einer Nachmessung angeboten');
  await page.locator('input[name="b2b"]').check();
  await page.locator('input[name="terms"]').check();
  await page.locator('[data-testid="buy-form"] button[type="submit"]').click();
  await page.waitForURL(/\/kasse\//, { timeout: 30_000 });
  await page.locator('form:has(input[name="sessionId"]) button[type="submit"]').first().click();
  await page.waitForURL(/\/bericht\//, { timeout: 30_000 });
  const reUrl = page.url().split('?')[0];
  const reId = reUrl.split('/bericht/')[1];
  await until(page, async () => (await sql(`select status from report where id = $1`, [reId]))[0]?.status === 'ready', 600_000, 'Nachmessung fertig');
  const [same] = await sql(`select (select plan->'promptIds' from collection where id = a.collection_id) = (select plan->'promptIds' from collection where id = b.collection_id) as same,
    (select plan->'engines' from collection where id = a.collection_id) = (select plan->'engines' from collection where id = b.collection_id) as same_engines, b.previous_report_id = a.id as linked
    from report a, report b where a.id = $1 and b.id = $2`, [reportId, reId]);
  if (!same?.same || !same?.linked) fail('Nachmessung nutzt nicht dieselben Fragen bzw. ist nicht mit dem Vorbericht verknüpft');
  if (!same?.same_engines) fail('Nachmessung nutzt nicht dieselben KI-Suchen wie der Vorbericht');
  await page.goto(reUrl, { waitUntil: 'domcontentloaded' });
  await shot(page, 'nachmessung-fertig');
  ok('Nachmessung fertig, gleiche Fragen, mit Vorbericht verknüpft');

  if (errors.length) fail(`JavaScript-Fehler im Browser: ${errors.slice(0, 3).join(' | ')}`);
  console.log(`\nAlles grün. Screenshots + PDF: ${SHOTS}`);
} catch (e) {
  await shot(page, 'fehler').catch(() => {});
  console.error(`✗ ${e.message}\n  Seite: ${page.url()}`);
  process.exitCode = 1;
} finally {
  await browser.close();
}
