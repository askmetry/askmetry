// Kompletter Durchlauf der gehosteten Version als Kunde, mit echten KIs und einem Screenshot je Schritt.
// Aufruf aus dem Repo-Root: node <dieses Skript>   ·  Umgebung: WT_URL (Website), WT_SHOTS (Zielordner)
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(path.resolve('package.json'));
const { chromium } = require('playwright-core');
const pg = createRequire(path.resolve('packages/db/package.json'))('pg');

const BASE = 'http://localhost:3010';
const SITE = process.env.WT_URL ?? 'https://paylindo.de';
const SHOTS = process.env.WT_SHOTS ?? path.resolve("e2e/shots/rundgang");
const OUTBOX = path.resolve('.mail-outbox');
fs.mkdirSync(SHOTS, { recursive: true });
const DB = 'postgres://askmetry:askmetry@localhost:5433/askmetry';
async function sql(text, params = []) {
  const c = new pg.Client({ connectionString: DB });
  await c.connect();
  try { return (await c.query(text, params)).rows; } finally { await c.end(); }
}

const stamp = Date.now();
const email = `rundgang-${stamp}@askmetry.test`;
const password = `Rundgang-${stamp}-pw!`;
let n = 0;
const log = (m) => console.log(`[${new Date().toLocaleTimeString('de-DE')}] ${m}`);
const index = [];
async function shot(page, name, note = '') {
  const file = `${String(++n).padStart(2, '0')}-${name}.jpg`;
  // Fenster auf volle Seitenhöhe ziehen statt zusammengesetzter Aufnahme: die mitlaufende Kopfzeile bleibt oben.
  // Das Entwickler-Abzeichen von Next.js ausblenden (gibt es in Produktion nicht).
  await page.addStyleTag({ content: 'nextjs-portal{display:none!important}' }).catch(() => {});
  const h = await page.evaluate(() => Math.max(document.documentElement.scrollHeight, document.body.scrollHeight)).catch(() => 900);
  await page.setViewportSize({ width: 1280, height: Math.min(Math.max(h, 900), 15000) });
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(SHOTS, file), type: 'jpeg', quality: 82 });
  await page.setViewportSize({ width: 1280, height: 900 });
  index.push({ file, note, url: page.url().replace(BASE, '') });
  fs.writeFileSync(path.join(SHOTS, 'index.json'), JSON.stringify(index, null, 2));
  log(`Screenshot ${file}${note ? ` – ${note}` : ''}`);
}
const status = async (table, col, val) => (await sql(`select status from ${table} where ${col} = $1`, [val]))[0]?.status;

async function waitMail(test, ms = 120_000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const files = fs.readdirSync(OUTBOX).filter((f) => f.endsWith('.json')).sort().reverse();
    for (const f of files) {
      const m = JSON.parse(fs.readFileSync(path.join(OUTBOX, f), 'utf8'));
      const rcpt = Array.isArray(m.to) ? m.to.join(',') : String(m.to);
      if (rcpt.includes(email) && test(m)) return m;
    }
    await new Promise((r) => setTimeout(r, 1500));
  }
  throw new Error('Keine passende Mail gefunden');
}
const local = (u) => { const x = new URL(u); return `${BASE}${x.pathname}${x.search}`; };
const linkWith = (m, part) => m.links.find((l) => l.includes(part));

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2, locale: 'de-DE' });
await context.addCookies([{ name: 'askmetry_locale', value: 'de', url: BASE }]);
const page = await context.newPage();
page.on('dialog', (d) => d.accept());
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));

/** Mail als Bild festhalten (eigener Tab, damit der Ablauf nicht unterbrochen wird). */
async function mailShot(m, name) {
  const p = await context.newPage();
  await p.setViewportSize({ width: 760, height: 900 });
  const head = `<div style="font:14px system-ui;padding:16px 24px;background:#f3f4f6;border-bottom:1px solid #d1d5db"><b>Betreff:</b> ${m.subject}<br><b>Von:</b> ${String(m.from).replace(/</g, '&lt;')}<br><b>An:</b> ${m.to}${(m.attachments ?? []).length ? `<br><b>Anhang:</b> ${m.attachments.map((a) => a.filename).join(', ')}` : ''}</div>`;
  await p.setContent(head + m.html, { waitUntil: 'load' }).catch(() => {});
  const file = `${String(++n).padStart(2, '0')}-${name}.jpg`;
  await p.screenshot({ path: path.join(SHOTS, file), fullPage: true, type: 'jpeg', quality: 82 });
  index.push({ file, note: `Mail: ${m.subject}`, url: 'E-Mail' });
  fs.writeFileSync(path.join(SHOTS, 'index.json'), JSON.stringify(index, null, 2));
  log(`Screenshot ${file} – Mail „${m.subject}“`);
  await p.close();
}

const times = {};
try {
  // ── 1. Startseite ──
  await page.goto(BASE + '/', { waitUntil: 'networkidle' });
  await shot(page, 'startseite', 'Startseite');
  await page.locator('input[name="url"]').first().fill(SITE);
  await page.locator('input[name="url"]').first().scrollIntoViewIfNeeded();
  await shot(page, 'startseite-url-eingegeben', 'URL eingetragen');
  await page.locator('form:has(input[name="url"]) button[type="submit"]').first().click();
  await page.waitForURL(/\/check\/[^/]+$/, { timeout: 60_000 });
  const checkUrl = page.url();
  const token = checkUrl.split('/check/')[1];
  times.checkStart = Date.now();
  log(`Check gestartet: ${checkUrl}`);

  // ── 2. Warteansicht: bei jeder Zustandsänderung der Checkliste ein Bild ──
  await page.locator('[data-testid="agent-checklist"]').waitFor({ timeout: 30_000 });
  await shot(page, 'check-gestartet', 'Warteansicht direkt nach dem Start');
  let lastSig = '', lastShotAt = Date.now(), waitShots = 0, mailDone = false;
  while (Date.now() - times.checkStart < 12 * 60_000) {
    const st = await status('check_request', 'token', token);
    if (st === 'ready' || st === 'failed' || st === 'blocked') { log(`Check-Status: ${st}`); break; }
    const sig = await page.locator('[data-testid="agent-checklist"] li[data-step]').evaluateAll((els) => els.map((e) => `${e.getAttribute('data-step')}:${e.getAttribute('data-state')}`).join(',')).catch(() => lastSig);
    if (waitShots < 16 && sig && (sig !== lastSig || Date.now() - lastShotAt > 25_000)) {
      lastSig = sig; lastShotAt = Date.now(); waitShots++;
      const cur = sig.split(',').filter((s) => s.endsWith(':current')).map((s) => s.split(':')[0]).join(', ');
      await shot(page, `check-wartet-${st}`, `Warteansicht (${st}), aktiv: ${cur || '–'}`);
    }
    // einmal: Benachrichtigung per Mail anfordern (mit Einwilligung)
    if (!mailDone && st === 'measuring' && await page.locator('#check-email').count()) {
      mailDone = true;
      await page.locator('#check-email').fill(email);
      await page.locator('[data-testid="check-consent"]').check().catch(() => {});
      await shot(page, 'check-benachrichtigung-formular', 'Benachrichtigung per Mail: Formular ausgefüllt');
      await page.locator('[data-testid="check-email-form"] button[type="submit"]').click();
      await page.locator('[data-testid="check-email-sent"]').waitFor({ timeout: 20_000 }).catch(() => {});
      await shot(page, 'check-benachrichtigung-gesendet', 'Benachrichtigung angefordert');
    }
    await page.waitForTimeout(1200);
  }
  times.checkReady = Date.now();
  const stCheck = await status('check_request', 'token', token);
  if (stCheck !== 'ready') { await shot(page, 'check-nicht-fertig', `Check endete mit Status ${stCheck}`); throw new Error(`Check nicht fertig: ${stCheck}`); }

  // Bestätigungsmail + Bestätigungsseite
  if (mailDone) {
    const vm = await waitMail((m) => m.links.some((l) => l.includes('/bestaetigen'))).catch(() => null);
    if (vm) {
      await mailShot(vm, 'mail-bestaetigung');
      await page.goto(local(linkWith(vm, '/bestaetigen')), { waitUntil: 'networkidle' });
      await shot(page, 'check-email-bestaetigt', 'Seite nach Klick auf den Bestätigungslink');
    }
  }

  // ── 3. Ergebnis des Checks ──
  await page.goto(checkUrl, { waitUntil: 'networkidle' });
  await page.locator('[data-testid="buy-strategy"]').waitFor({ timeout: 60_000 });
  await shot(page, 'check-ergebnis', 'Ergebnis des Schnell-Checks (ganze Seite)');
  if (await page.locator('[data-testid="question-editor-toggle"]').count()) {
    await page.locator('[data-testid="question-editor-toggle"]').click();
    await page.waitForTimeout(800);
    await shot(page, 'check-fragen-editor', 'Fragen vor dem Kauf bearbeiten (aufgeklappt)');
  }
  for (const sel of ['[data-testid="topic-editor-toggle"]', '[data-testid="topics-editor-toggle"]']) {
    if (await page.locator(sel).count()) { await page.locator(sel).first().click(); await page.waitForTimeout(800); await shot(page, 'check-themen-editor', 'Themen für den Strategiebericht (aufgeklappt)'); break; }
  }
  if (mailDone) {
    const rm = await waitMail((m) => m.links.some((l) => l.includes(`/check/${token}`)) && !m.links.some((l) => l.includes('/bestaetigen')), 60_000).catch(() => null);
    if (rm) await mailShot(rm, 'mail-check-fertig');
  }

  // ── 4. Kauf: Registrierung, Bestätigung, Kaufformular, Kasse ──
  await page.locator('[data-testid="buy-compact"]').click();
  await page.waitForURL((u) => u.pathname === '/signup', { timeout: 20_000 })
    .catch(() => page.getByRole('link', { name: /registrier|konto anlegen/i }).first().click());
  await page.waitForURL((u) => u.pathname === '/signup', { timeout: 30_000 });
  await page.waitForLoadState('networkidle');
  await shot(page, 'registrierung', 'Registrierung (leer)');
  if (await page.locator('#name').count()) await page.locator('#name').fill('Rundgang Testkunde');
  await page.locator('#email').fill(email);
  await page.locator('#password').fill(password);
  await shot(page, 'registrierung-ausgefuellt', 'Registrierung ausgefüllt');
  await page.locator('form button[type="submit"]').first().click();
  await page.waitForTimeout(2500);
  await shot(page, 'registrierung-abgeschickt', 'Nach dem Absenden: Hinweis auf Bestätigungsmail');
  const am = await waitMail((m) => m.links.some((l) => l.includes('/api/auth/verify-email')));
  await mailShot(am, 'mail-konto-bestaetigen');
  await page.goto(local(linkWith(am, '/api/auth/verify-email')), { waitUntil: 'networkidle' });
  await page.waitForURL((u) => u.pathname === '/kaufen', { timeout: 30_000 }).catch(async () => {
    await shot(page, 'nach-bestaetigung', 'Seite nach der Konto-Bestätigung');
    await page.goto(`${BASE}/kaufen?tier=compact&check=${encodeURIComponent(token)}`, { waitUntil: 'networkidle' });
  });
  await page.locator('[data-testid="buy-form"]').waitFor({ timeout: 30_000 });
  await shot(page, 'kaufen', 'Kaufformular Standortbestimmung');
  await page.locator('input[name="b2b"]').check();
  await page.locator('input[name="terms"]').check();
  await shot(page, 'kaufen-angehakt', 'Kaufformular mit B2B- und AGB-Häkchen');
  await page.locator('[data-testid="buy-form"] button[type="submit"]').click();
  await page.waitForURL(/\/kasse\//, { timeout: 30_000 });
  await page.waitForLoadState('networkidle');
  await shot(page, 'kasse', 'Test-Kasse (ersetzt lokal Stripe Checkout)');
  await page.locator('form:has(input[name="sessionId"]) button[type="submit"]').first().click();
  await page.waitForURL(/\/w\/[^/]+\/bericht\/[^/?]+/, { timeout: 30_000 });
  times.paid = Date.now();
  const reportUrl = page.url().split('?')[0];
  const reportId = reportUrl.split('/bericht/')[1];
  const slug = reportUrl.split('/w/')[1].split('/')[0];
  log(`Bezahlt → Bericht ${reportId} (Arbeitsbereich ${slug})`);
  await page.waitForLoadState('networkidle').catch(() => {});
  await shot(page, 'bericht-nach-zahlung', 'Berichtsseite direkt nach der Zahlung');

  // ── 5. Messung: Fortschritt je KI ──
  let lastProg = '', lastAt = 0, progShots = 0;
  while (Date.now() - times.paid < 75 * 60_000) {
    const st = await status('report', 'id', reportId);
    if (st === 'ready' || st === 'failed') { log(`Bericht-Status: ${st}`); break; }
    const [p] = await sql(`select count(*) filter (where ru.status in ('done','failed'))::int as fin, count(*)::int as total from report r join run ru on ru.collection_id = r.collection_id where r.id = $1`, [reportId]);
    const bucket = p?.total ? Math.floor((p.fin / p.total) * 5) : -1; // Bild bei 0/20/40/60/80 %
    if (progShots < 10 && (`${st}:${bucket}` !== lastProg || Date.now() - lastAt > 6 * 60_000)) {
      lastProg = `${st}:${bucket}`; lastAt = Date.now(); progShots++;
      await page.goto(reportUrl, { waitUntil: 'domcontentloaded' }).catch(() => {});
      await page.waitForTimeout(1500);
      await shot(page, `bericht-messung-${st}`, `Messung läuft (${st}), ${p?.fin ?? 0} von ${p?.total ?? '?'} Abfragen fertig`);
    }
    await page.waitForTimeout(5000);
  }
  times.reportReady = Date.now();
  const stRep = await status('report', 'id', reportId);
  await page.goto(reportUrl, { waitUntil: 'networkidle' });
  await shot(page, 'bericht-fertig', `Berichtsseite (${stRep})`);
  if (stRep !== 'ready') throw new Error(`Bericht nicht fertig: ${stRep}`);

  // PDF + Mail
  const pdfHref = await page.locator('[data-testid="report-pdf"]').getAttribute('href');
  const pdf = await page.request.get(BASE + pdfHref);
  fs.writeFileSync(path.join(SHOTS, 'bericht.pdf'), await pdf.body());
  log('PDF gespeichert');
  const repMail = await waitMail((m) => (m.attachments ?? []).some((a) => /\.pdf$/i.test(a.filename)), 180_000).catch(() => null);
  if (repMail) await mailShot(repMail, 'mail-bericht-fertig');

  // ── 6. Arbeitsbereich: jede Seite ──
  const visit = async (p, name, note) => {
    await page.goto(BASE + p, { waitUntil: 'networkidle' }).catch(() => {});
    await shot(page, name, note);
  };
  await visit(`/w/${slug}`, 'ws-uebersicht', 'Arbeitsbereich: Übersicht');
  await visit(`/w/${slug}/massnahmen`, 'ws-massnahmen', 'Maßnahmen-Liste');
  const recHref = await page.locator(`a[href^="/w/${slug}/massnahmen/"]`).first().getAttribute('href').catch(() => null);
  if (recHref) await visit(recHref, 'ws-massnahme-detail', 'Eine Maßnahme im Detail');
  await visit(`/w/${slug}/fragen`, 'ws-fragen', 'Fragen-Übersicht (Matrix je KI)');
  const qHref = await page.locator(`a[href^="/w/${slug}/fragen/"]`).first().getAttribute('href').catch(() => null);
  if (qHref) await visit(qHref, 'ws-frage-detail', 'Eine Frage mit den Antworten aller KIs');
  await visit(`/w/${slug}/analyse`, 'ws-analyse', 'Analyse');
  await visit(`/w/${slug}/quellen`, 'ws-quellen', 'Quellen');
  await visit(`/w/${slug}/berichte`, 'ws-berichte', 'Berichte');
  await visit(`/w/${slug}/leitfaden`, 'ws-leitfaden', 'GEO-Leitfaden');
  for (const s of ['', '/marke', '/wettbewerber', '/fragen', '/messung', '/kosten', '/workspace']) {
    await visit(`/w/${slug}/settings${s}`, `ws-einstellungen${s.replace('/', '-') || '-start'}`, `Einstellungen${s || ''}`);
  }
  await visit('/konto', 'konto', 'Konto');
  await visit('/w', 'arbeitsbereiche', 'Liste der Arbeitsbereiche');

  // ── 7. Nachmessung: Angebot und Kaufformular (nicht bezahlt, damit keine zweite Messung startet) ──
  await visit(`/w/${slug}/berichte?nachmessung=${reportId}`, 'nachmessung-angebot', 'Angebot Nachmessung');
  const reLink = page.getByRole('link', { name: /nachmessung/i }).first();
  if (await reLink.count()) {
    await reLink.click();
    await page.locator('[data-testid="buy-form"]').waitFor({ timeout: 30_000 }).catch(() => {});
    await shot(page, 'nachmessung-kaufen', 'Kaufformular Nachmessung (nicht abgeschickt)');
  }

  // ── 8. Rechtliches und Abmelden ──
  for (const [p, name] of [['/impressum', 'impressum'], ['/agb', 'agb'], ['/datenschutz', 'datenschutz'], ['/unterauftragnehmer', 'unterauftragnehmer'], ['/leitfaden', 'leitfaden-oeffentlich']]) {
    await visit(p, `seite-${name}`, p);
  }

  // Kennzahlen
  const [c] = await sql(`select cost_usd, summary->>'responses' as responses, summary->'engines' as engines from check_request where token = $1`, [token]);
  const runs = await sql(`select ru.engine, count(*)::int as total, count(*) filter (where ru.status = 'done')::int as done, count(*) filter (where ru.status = 'failed')::int as failed, round(sum(coalesce(ru.cost_usd, 0))::numeric, 3) as cost
    from report r join run ru on ru.collection_id = r.collection_id where r.id = $1 group by 1 order by 1`, [reportId]).catch((e) => [{ error: e.message }]);
  const checkRuns = await sql(`select ru.engine, count(*)::int as total, count(*) filter (where ru.status = 'done')::int as done, round(sum(coalesce(ru.cost_usd, 0))::numeric, 3) as cost
    from check_request c join collection co on co.workspace_id = c.workspace_id join run ru on ru.collection_id = co.id where c.token = $1 group by 1 order by 1`, [token]).catch((e) => [{ error: e.message }]);
  const result = {
    email, token, reportId, slug,
    checkSeconds: Math.round((times.checkReady - times.checkStart) / 1000),
    reportMinutes: Math.round((times.reportReady - times.paid) / 6000) / 10,
    check: c, checkRuns, reportRuns: runs, jsErrors: errors.slice(0, 5),
  };
  fs.writeFileSync(path.join(SHOTS, 'ergebnis.json'), JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
  log(`Fertig. ${n} Screenshots in ${SHOTS}`);
} catch (e) {
  await shot(page, 'fehler', `Abbruch: ${e.message}`).catch(() => {});
  console.error(`✗ ${e.message}\n  Seite: ${page.url()}`);
  fs.writeFileSync(path.join(SHOTS, 'ergebnis.json'), JSON.stringify({ error: e.message, url: page.url(), email, jsErrors: errors.slice(0, 5) }, null, 2));
  process.exitCode = 1;
} finally {
  await browser.close();
}
