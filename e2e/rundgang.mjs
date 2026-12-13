// Kompletter Durchlauf der gehosteten Version als Kunde, mit echten KIs und einem Screenshot je Schritt.
// Aufruf aus dem Repo-Root: node <dieses Skript>   ·  Umgebung: WT_URL (Website), WT_SHOTS (Zielordner)
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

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
/**
 * Textlast: sichtbare Wörter (innerText) des Hauptinhalts bzw. eines Bausteins. Eingeklapptes zählt nicht mit –
 * gezählt wird, was jemand ohne Klick lesen müsste. Landet als `words` in index.json und je Abschnitt in woerter.json.
 */
const countWords = (text) => String(text ?? '').split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
async function wordsOf(page, selector = 'main') {
  const el = page.locator(selector).first();
  if (!(await el.count().catch(() => 0))) return selector === 'main' ? wordsOf(page, 'body') : null;
  return countWords(await el.innerText().catch(() => ''));
}
const sections = {};
async function sectionWords(page, key, map) {
  const out = {};
  for (const [name, sel] of Object.entries(map)) out[name] = await wordsOf(page, sel);
  sections[key] = out;
  fs.writeFileSync(path.join(SHOTS, 'woerter.json'), JSON.stringify(sections, null, 2));
}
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
  index.push({ file, note, url: page.url().replace(BASE, ''), words: await wordsOf(page) });
  fs.writeFileSync(path.join(SHOTS, 'index.json'), JSON.stringify(index, null, 2));
  log(`Screenshot ${file}${note ? ` – ${note}` : ''}`);
}
/** Nur der sichtbare Ausschnitt (ohne das Fenster zu vergrößern) – für alles, was vom Scrollen abhängt, z. B. die Kaufleiste. */
async function shotView(page, name, note = '') {
  const file = `${String(++n).padStart(2, '0')}-${name}.jpg`;
  await page.addStyleTag({ content: 'nextjs-portal{display:none!important}' }).catch(() => {});
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(SHOTS, file), type: 'jpeg', quality: 82 });
  index.push({ file, note, url: page.url().replace(BASE, '') });
  fs.writeFileSync(path.join(SHOTS, 'index.json'), JSON.stringify(index, null, 2));
  log(`Screenshot ${file}${note ? ` – ${note}` : ''}`);
}
/** Ein einzelner Baustein der Seite (mit etwas Rand). */
async function shotPart(page, selector, name, note = '') {
  const el = page.locator(selector).first();
  if (!(await el.count())) { log(`(kein Screenshot ${name}: ${selector} fehlt)`); return; }
  const file = `${String(++n).padStart(2, '0')}-${name}.jpg`;
  await page.addStyleTag({ content: 'nextjs-portal{display:none!important}' }).catch(() => {});
  // Ist der Baustein höher als das Fenster, setzt die Aufnahme mehrere Ausschnitte zusammen – mitlaufende Kopfzeile und
  // Kaufleiste lägen dann mitten im Bild. Deshalb für die Aufnahme das Fenster vergrößern und beide ausblenden.
  const before = page.viewportSize();
  const box = await el.boundingBox();
  const hide = await page.addStyleTag({ content: 'header{position:static!important}[data-testid="sticky-buy"]{display:none!important}' }).catch(() => null);
  if (before && box && box.height + 160 > before.height) await page.setViewportSize({ width: before.width, height: Math.min(Math.ceil(box.height) + 160, 15000) });
  await el.scrollIntoViewIfNeeded();
  await page.waitForFunction((s2) => [...document.querySelectorAll(`${s2} img`)].every((i) => i.complete), selector, { timeout: 10_000 }).catch(() => {});
  await page.waitForTimeout(300);
  await el.screenshot({ path: path.join(SHOTS, file), type: 'jpeg', quality: 82 });
  await hide?.evaluate((n) => n.remove()).catch(() => {});
  if (before) await page.setViewportSize(before);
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
// WT_IP (optional): Absender-IP für diesen Lauf (x-forwarded-for). Nötig, wenn am selben Tag schon mehrere Läufe die
// 24-h-Grenze der Mail-Benachrichtigung je Anschluss ausgeschöpft haben – sonst fehlen die Bilder der Check-Mails.
const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2, locale: 'de-DE', ...(process.env.WT_IP ? { extraHTTPHeaders: { 'x-forwarded-for': process.env.WT_IP } } : {}) });
await context.addCookies([{ name: 'askmetry_locale', value: 'de', url: BASE }]);
const page = await context.newPage();
page.on('dialog', (d) => d.accept());
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));

/**
 * Mail als Bild festhalten: eigener Browser-Kontext, der von Anfang an 760 px breit ist (ein nachträglich verkleinertes
 * Fenster lieferte gekachelte, abgeschnittene Bilder), Mail-HTML unverändert laden, Kopfzeilen danach einfügen, dann eine
 * normale Aufnahme der ganzen Seite – die Mail ist genau einmal und vollständig zu sehen.
 */
async function mailShot(m, name) {
  const mailContext = await browser.newContext({ viewport: { width: 760, height: 900 }, deviceScaleFactor: 2, locale: 'de-DE' });
  const p = await mailContext.newPage();
  const esc = (x) => String(x).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const head = `<div style="font:14px system-ui;padding:16px 24px;background:#f3f4f6;border-bottom:1px solid #d1d5db;color:#111"><b>Betreff:</b> ${esc(m.subject)}<br><b>Von:</b> ${esc(m.from)}<br><b>An:</b> ${esc(m.to)}${(m.attachments ?? []).length ? `<br><b>Anhang:</b> ${esc(m.attachments.map((a) => a.filename).join(', '))}` : ''}</div>`;
  await p.setContent(m.html, { waitUntil: 'load' }).catch(() => {});
  const words = countWords(await p.locator('body').innerText().catch(() => ''));
  await p.evaluate((h) => { document.body.insertAdjacentHTML('afterbegin', h); document.documentElement.style.height = 'auto'; document.body.style.height = 'auto'; document.body.style.minHeight = '0'; }, head);
  await p.waitForTimeout(200);
  const file = `${String(++n).padStart(2, '0')}-${name}.jpg`;
  await p.screenshot({ path: path.join(SHOTS, file), fullPage: true, type: 'jpeg', quality: 82 });
  index.push({ file, note: `Mail: ${m.subject}`, url: 'E-Mail', words });
  fs.writeFileSync(path.join(SHOTS, 'index.json'), JSON.stringify(index, null, 2));
  log(`Screenshot ${file} – Mail „${m.subject}“`);
  await mailContext.close();
}

/** Zeitpunkte, die der Rundgang für die Erinnerungsmail verschiebt – beide Spalten werden wiederhergestellt (auch bei Abbruch). */
let shifted = null;
async function restoreShifted() {
  if (!shifted) return;
  const s = shifted;
  shifted = null;
  const c = new pg.Client({ connectionString: DB });
  await c.connect();
  try {
    await c.query('begin');
    await c.query(`update check_request set ready_at = $2, email_verified_at = $3 where token = $1`, [s.token, s.ready_at, s.email_verified_at]);
    await c.query('commit');
  } catch (e) {
    await c.query('rollback').catch(() => {});
    console.error(`✗ Zeitpunkte des Checks ${s.token} nicht wiederhergestellt: ${e.message}`);
  } finally {
    await c.end().catch(() => {});
  }
}
let closing = false;
async function cleanup() {
  if (closing) return;
  closing = true;
  await restoreShifted().catch(() => {});
  await browser.close().catch(() => {});
}
// Strg+C / kill: verschobene Zeitpunkte zurückstellen und den Browser schließen, dann beenden
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { console.error(`\n${sig} – räume auf …`); cleanup().finally(() => process.exit(130)); });

const times = {};
try {
  // ── 1. Startseite ──
  await page.goto(BASE + '/', { waitUntil: 'networkidle' });
  const homeHeight = await page.evaluate(() => document.documentElement.scrollHeight);
  await shot(page, 'startseite', `Startseite (${homeHeight} px hoch bei 1280 px Breite)`);
  await sectionWords(page, 'startseite', {
    gesamt: 'main', hero: 'main > section:first-of-type', massnahmen: '#massnahmen', 'so-gehts': '#so-gehts', preise: '#preise',
    methode: '#methode', vertrauen: 'section[aria-labelledby="vertrauen-titel"]', faq: '#faq', abschluss: '#start',
  });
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
    // einmal: das Benachrichtigungs-Formular der Warteansicht zeigen (nicht absenden – die Adresse hinterlässt der Rundgang
    // erst auf der fertigen Ergebnisseite über „Ergebnis per Mail sichern“)
    if (!mailDone && st === 'measuring' && await page.locator('#check-email').count()) {
      mailDone = true;
      await page.locator('#check-email').fill(email);
      await shot(page, 'check-benachrichtigung-formular', 'Warteansicht: Benachrichtigung per Mail (ausgefüllt, nicht abgeschickt)');
      await page.locator('#check-email').fill('');
    }
    await page.waitForTimeout(1200);
  }
  times.checkReady = Date.now();
  const stCheck = await status('check_request', 'token', token);
  if (stCheck !== 'ready') { await shot(page, 'check-nicht-fertig', `Check endete mit Status ${stCheck}`); throw new Error(`Check nicht fertig: ${stCheck}`); }

  // ── 3. Ergebnis des Checks ──
  await page.goto(checkUrl, { waitUntil: 'networkidle' });
  await page.locator('[data-testid="buy-strategy"]').waitFor({ timeout: 60_000 });
  await shotView(page, 'check-ergebnis-oben', 'Ergebnis: erster Bildschirm (Urteil, Score, erster Befund)');
  await shot(page, 'check-ergebnis', 'Ergebnis des Schnell-Checks (ganze Seite)');
  await sectionWords(page, 'ergebnis', {
    gesamt: '[data-testid="check-ready"]', kopf: '#teaser-head', befunde: '[data-testid="check-findings"]', warum: '[data-testid="check-why"]',
    massnahme: 'section[aria-labelledby="t-recs"]', vorschau: '[data-testid="teaser-locked"]', kaufoptionen: '#kaufen',
    mail: '[data-testid="check-save"]', fragen: '[data-testid="check-questions"]', methode: '[aria-labelledby="t-method"], [data-testid="check-method"]',
  });
  await shotPart(page, '[data-testid="check-why"]', 'check-warum-das-zaehlt', '„Warum das zählt“ mit Quelle');
  // Beispielseiten werden erst beim Hinscrollen geladen (loading="lazy") – vor der Aufnahme abwarten
  const imagesLoaded = (p, sel) => p.waitForFunction((s) => [...document.querySelectorAll(`${s} img`)].every((i) => i.complete && i.naturalWidth > 0), sel, { timeout: 10_000 }).catch(() => log('Beispielseiten nicht geladen'));
  await page.locator('[data-testid="sample-report"]').scrollIntoViewIfNeeded();
  await imagesLoaded(page, '[data-testid="sample-report"]');
  await shotPart(page, '[data-testid="teaser-locked"]', 'check-berichtsvorschau', 'Berichtsvorschau „Das steht in deinem Bericht“ mit den drei Seiten des Beispielberichts');
  await shotPart(page, '[data-testid="check-save"]', 'check-ergebnis-per-mail', '„Ergebnis per Mail sichern“ (leer, steht jetzt hinter den Kaufoptionen)');
  // Kaufleiste: erscheint, sobald der Kopf aus dem Bild ist – am Desktop und am Handy
  await page.locator('#t-recs').scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollBy(0, 250));
  await page.waitForFunction(() => document.querySelector('[data-testid="sticky-buy"]')?.getAttribute('data-visible') === 'true', null, { timeout: 5000 }).catch(() => log('Kaufleiste nicht sichtbar geworden'));
  await shotView(page, 'check-kaufleiste', 'Feste Kaufleiste am unteren Rand (sichtbar nach dem Kopf)');
  {
    const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'de-DE' });
    await phone.addCookies([{ name: 'askmetry_locale', value: 'de', url: BASE }]);
    const mp = await phone.newPage();
    await mp.goto(checkUrl, { waitUntil: 'networkidle' });
    const firstCase = await mp.locator('[data-testid="finding-case"]').first().boundingBox();
    await shotView(mp, 'check-ergebnis-handy-oben', `Handy (390 × 844): erster Bildschirm – erste Befundkarte beginnt bei ${Math.round(firstCase?.y ?? -1)} px`);
    await mp.locator('#t-recs').scrollIntoViewIfNeeded();
    await mp.evaluate(() => window.scrollBy(0, 300));
    await mp.waitForFunction(() => document.querySelector('[data-testid="sticky-buy"]')?.getAttribute('data-visible') === 'true', null, { timeout: 5000 }).catch(() => log('Kaufleiste (Handy) nicht sichtbar geworden'));
    const barBox = await mp.locator('[data-testid="sticky-buy"]').boundingBox();
    await shotView(mp, 'check-kaufleiste-handy', `Handy: Kaufleiste (${Math.round(barBox?.height ?? 0)} px hoch, kurzer Text ohne Abschneiden)`);
    await mp.locator('[data-testid="sample-report"]').scrollIntoViewIfNeeded();
    await imagesLoaded(mp, '[data-testid="sample-report"]');
    await mp.evaluate(() => window.scrollBy(0, -80));
    await shotView(mp, 'check-beispielseiten-handy', 'Handy: Beispielseiten zum Wischen');
    await mp.locator('#kaufen').scrollIntoViewIfNeeded();
    await mp.waitForTimeout(600);
    await shotView(mp, 'check-kaufoptionen-handy', 'Handy: Kaufoptionen (Kaufleiste ausgeblendet)');
    await phone.close();
  }
  // „Ergebnis per Mail sichern“: Adresse hinterlassen → Bestätigungsmail → Link → Fertig-Mail mit dem Link zur Seite
  if (await page.locator('[data-testid="check-save"] #check-email').count()) {
    await page.locator('#check-email').fill(email);
    await page.locator('[data-testid="check-consent"]').check().catch(() => {});
    await shotPart(page, '[data-testid="check-save"]', 'check-ergebnis-per-mail-ausgefuellt', '„Ergebnis per Mail sichern“ ausgefüllt (mit Einwilligung)');
    await page.locator('[data-testid="check-email-form"] button[type="submit"]').click();
    await page.locator('[data-testid="check-email-sent"]').waitFor({ timeout: 20_000 }).catch(() => {});
    await shotPart(page, '[data-testid="check-save"]', 'check-ergebnis-per-mail-gesendet', 'Nach dem Absenden: Bitte Link bestätigen');
    const vm = await waitMail((m) => m.links.some((l) => l.includes('/bestaetigen'))).catch(() => null);
    if (vm) {
      await mailShot(vm, 'mail-bestaetigung');
      // der Link bestätigt nicht von selbst: erst die Seite mit dem Knopf, dann der Klick
      await page.goto(local(linkWith(vm, '/bestaetigen')), { waitUntil: 'networkidle' });
      await shotView(page, 'check-email-bestaetigen', 'Seite hinter dem Bestätigungslink: bestätigt wird per Knopf');
      await page.locator('[data-testid="check-confirm-submit"]').click();
      await page.waitForURL((u) => u.searchParams.get('bestaetigt') === '1', { timeout: 20_000 }).catch(() => {});
      await page.waitForLoadState('networkidle').catch(() => {});
      await shotView(page, 'check-email-bestaetigt', 'Ergebnisseite nach der Bestätigung');
      const isReady = (m) => m.links.some((l) => l.includes(`/check/${token}`)) && !m.links.some((l) => l.includes('/bestaetigen')) && !m.links.some((l) => l.includes('/abmelden'));
      const rm = await waitMail(isReady, 60_000).catch(() => null);
      if (rm) await mailShot(rm, 'mail-check-fertig');
      // Erinnerungsmail (mit Einwilligung, 24 h nach Ergebnis und Bestätigung): Zeitpunkte in der Dev-Datenbank um 25 h
      // zurückstellen, der Worker verschickt sie im nächsten Durchgang; danach den Zeitpunkt des Ergebnisses wiederherstellen
      const [before] = await sql(`select ready_at, email_verified_at from check_request where token = $1`, [token]);
      shifted = { token, ready_at: before.ready_at, email_verified_at: before.email_verified_at };
      await sql(`update check_request set ready_at = now() - interval '25 hours', email_verified_at = now() - interval '25 hours' where token = $1`, [token]);
      const rem = await waitMail((m) => m.links.some((l) => l.includes('/abmelden')) && m.links.some((l) => l.includes(`/check/${token}`)), 150_000).catch(() => null);
      await restoreShifted();
      if (rem) await mailShot(rem, 'mail-check-erinnerung');
      else {
        // Der Worker verschickt keine Erinnerung, wenn es zur Domain schon einen Kauf gibt (in der Dev-Datenbank nach früheren
        // Rundgängen der Fall). Dann dieselbe Mail aus Vorlage und Daten dieses Checks bauen – nur fürs Bild, nichts wird verschickt.
        const core = (f) => import(pathToFileURL(path.resolve('packages/core/src', f)).href);
        process.env.DATABASE_URL ??= DB;
        process.env.ASKMETRY_HOSTED ??= '1';
        process.env.ASKMETRY_PUBLIC_URL ??= BASE;
        const [{ mailTemplates }, { loadAnswers, pickFindings }, { engineName }, { closeDb }] = await Promise.all([
          core('mail/templates.ts'), core('hosted/findings.ts'), core('recommend/present.ts'), import(pathToFileURL(path.resolve('packages/db/src/index.ts')).href),
        ]);
        const [c] = await sql(`select domain, collection_id, summary from check_request where token = $1`, [token]);
        const gap = pickFindings(await loadAnswers(c.collection_id), { simulated: !!c.summary.simulated }).gaps[0];
        await closeDb();
        const mail = mailTemplates.checkReminder({
          lang: 'de', domain: c.domain, brandName: c.summary.brand.name, checkUrl: checkUrl, optOutUrl: `${BASE}/abmelden?e=beispiel&sig=beispiel`, simulated: !!c.summary.simulated,
          finding: gap ? { question: gap.question, engine: engineName(gap.engine, 'de'), competitors: gap.competitors } : null,
          mentioned: { n: c.summary.responsesMentioned, of: c.summary.responses },
        });
        await mailShot({ ...mail, from: 'Askmetry <noreply@localhost>', to: email }, 'mail-check-erinnerung');
        index[index.length - 1].note += ' (aus Vorlage und Check-Daten gebaut: für diese Domain gibt es in der Dev-Datenbank schon einen Kauf, der Worker verschickt dann keine Erinnerung)';
        fs.writeFileSync(path.join(SHOTS, 'index.json'), JSON.stringify(index, null, 2));
      }
    }
  }
  // Fragen und Themen: eingeklappt unter den Kaufoptionen
  await page.goto(checkUrl, { waitUntil: 'networkidle' });
  if (await page.locator('[data-testid="check-questions-toggle"]').count()) {
    await page.locator('[data-testid="check-questions-toggle"]').click();
    if (await page.locator('[data-testid="question-editor-toggle"]').count()) await page.locator('[data-testid="question-editor-toggle"]').click();
    await page.waitForTimeout(800);
    await shotPart(page, '[data-testid="check-questions"]', 'check-fragen-themen', 'Fragen und Themen vor dem Kauf bearbeiten (aufgeklappt)');
  }

  // ── 4. Kauf: Registrierung (ohne Umweg über das Postfach), Kaufformular, Kasse ──
  await page.locator('[data-testid="buy-compact"]').click();
  await page.waitForURL((u) => u.pathname === '/signup', { timeout: 20_000 })
    .catch(() => page.getByRole('link', { name: /registrier|konto anlegen/i }).first().click());
  await page.waitForURL((u) => u.pathname === '/signup', { timeout: 30_000 });
  await page.waitForLoadState('networkidle');
  await shot(page, 'registrierung', 'Registrierung aus der Kaufstrecke: Schritt 1 von 3, Produkt und Preis');
  await page.locator('#email').fill(email);
  await page.locator('#password').fill(password);
  await shot(page, 'registrierung-ausgefuellt', 'Registrierung ausgefüllt');
  await page.locator('form button[type="submit"]').first().click();
  // direkt weiter zum Kaufformular – die Bestätigungsmail kommt trotzdem, sperrt aber nichts
  await page.waitForURL((u) => u.pathname === '/kaufen', { timeout: 30_000 });
  await page.locator('[data-testid="buy-form"]').waitFor({ timeout: 30_000 });
  await page.waitForLoadState('networkidle').catch(() => {});
  await shot(page, 'kaufen', 'Kaufformular Standortbestimmung mit Lieferadresse (noch unbestätigt)');
  // Handy: Preis und Bestellformular stehen vor „Das ist enthalten“ (gleiche Sitzung, nur das Fenster ist schmal)
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(300);
  const formTop = await page.locator('[data-testid="buy-form"]').boundingBox();
  await shotView(page, 'kaufen-handy', `Handy (390 × 844): Kaufformular beginnt bei ${Math.round(formTop?.y ?? -1)} px`);
  await page.setViewportSize({ width: 1280, height: 900 });
  const am = await waitMail((m) => m.links.some((l) => l.includes('/api/auth/verify-email'))).catch(() => null);
  if (am) await mailShot(am, 'mail-konto-bestaetigen');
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
  await cleanup();
}
