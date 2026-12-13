// Gekaufte Berichte (HOSTED.md „Ablauf“ 6–9): vorbereiten, bezahlt, starten, fertigstellen (PDF + Mail), Erinnerung.
import { brand, checkRequest, collection, db, prompt, recommendation, recommendationGeneration, report, reportFile, run, topic, user, workspace, workspaceMember } from '@askmetry/db';
import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, lte, ne, or, sql } from 'drizzle-orm';
import crypto from 'node:crypto';
import { mailTemplates, sendMail } from '../mail/index.ts';
import { firstTopRecommendation, overviewFrom } from '../recommend/brief.ts';
import { loadRecData } from '../recommend/index.ts';
import { localizeRec } from '../recommend/present.ts';
import { CollectionActiveError, createCollection, hasActiveCollection, parseCollectionPlan } from '../runner.ts';
import { hostedConfig, publicUrl, REMEASURE_REMINDER_DAYS, REPORT_CONCURRENCY, REPORT_MIN_PROMPTS, REPORT_SCOPE, type PaymentProvider, type ReportKind, type ReportTier } from './config.ts';
import { applyCheckQuestions } from './check-edit.ts';
import { generateMorePrompts, type DiscoveryAsker } from './discovery.ts';
import { trackEvent } from './funnel.ts';
import { canStartMeasurement, estimateMeasurementUsd } from './limits.ts';
import { notifyOps } from './notify.ts';
import { isOptedOut, optOutUrl } from './optout.ts';
import { collectionProgress, measurementState } from './progress.ts';
import type { ReportView } from './types.ts';
import { DAY_MS, errText, maskEmail } from './util.ts';

type Report = typeof report.$inferSelect;
type Lang = 'de' | 'en';

export interface PrepareReportInput {
  userId: string; tier: ReportTier; kind: ReportKind;
  /** Kauf aus einem Schnell-Check (Erstbericht) */
  checkId?: string;
  /** Kauf in einem bestehenden Kunden-Arbeitsbereich (Nachmessung oder weiterer Bericht); Mitgliedschaft prüft der Aufrufer */
  workspaceId?: string;
  amountCents: number; b2bConfirmedAt: Date; termsAcceptedAt: Date; termsVersion: string; provider: PaymentProvider;
}

export const TIER_LABEL: Record<Lang, Record<ReportTier, string>> = {
  de: { compact: 'Standortbestimmung', strategy: 'Strategiebericht' },
  en: { compact: 'Visibility baseline', strategy: 'Strategy report' },
};
const euro = (cents: number) => `${(cents / 100).toFixed(2).replace('.', ',')} €`;
/** so oft PDF-Erzeugung versuchen, dann Bericht als fehlgeschlagen buchen */
export const PDF_MAX_ATTEMPTS = 3;
const pdfAttempts = new Map<string, number>();
/** Versandversuche der Bericht-Mail je Worker-Lauf; danach Hinweis an Ops und keine weiteren Versuche */
export const MAIL_MAX_ATTEMPTS = 5;
const mailAttempts = new Map<string, number>();

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Marken, Themen und Prompts in einen neuen Kunden-Arbeitsbereich kopieren (keine Messdaten). */
async function copyWorkspace(tx: Tx, src: typeof workspace.$inferSelect): Promise<typeof workspace.$inferSelect> {
  const [ws] = await tx.insert(workspace).values({
    name: src.name, slug: `${src.slug.replace(/^check-/, 'w-').slice(0, 40)}-${crypto.randomBytes(3).toString('hex')}`,
    hostedKind: 'customer', scheduleEnabled: false, country: src.country, language: src.language,
    engines: src.engines, repetitions: src.repetitions, monthlyBudgetUsd: src.monthlyBudgetUsd,
  }).returning();
  const brands = await tx.select().from(brand).where(eq(brand.workspaceId, src.id)).orderBy(asc(brand.createdAt));
  if (brands.length) {
    await tx.insert(brand).values(brands.map((b) => ({
      workspaceId: ws.id, name: b.name, aliases: b.aliases, domains: b.domains, isOwn: b.isOwn, description: b.description,
      kind: b.kind, profileSource: b.profileSource, profileCheckedAt: b.profileCheckedAt, createdAt: b.createdAt,
    })));
  }
  const topics = await tx.select().from(topic).where(eq(topic.workspaceId, src.id));
  const topicMap = new Map<string, string>();
  for (const t of topics) topicMap.set(t.id, (await tx.insert(topic).values({ workspaceId: ws.id, name: t.name, createdAt: t.createdAt }).returning())[0].id);
  const prompts = await tx.select().from(prompt).where(eq(prompt.workspaceId, src.id)).orderBy(asc(prompt.createdAt));
  if (prompts.length) {
    await tx.insert(prompt).values(prompts.map((p) => ({
      workspaceId: ws.id, topicId: p.topicId ? topicMap.get(p.topicId) ?? null : null, text: p.text, language: p.language,
      country: p.country, tags: p.tags, active: p.active, createdAt: p.createdAt,
    })));
  }
  return ws;
}

/** Bericht anlegen (pending_payment) samt Kunden-Arbeitsbereich. Mitgliedschaft bei workspaceId prüft der Aufrufer. */
export async function prepareReport(input: PrepareReportInput): Promise<{ reportId: string; workspaceId: string; slug: string }> {
  if (!REPORT_SCOPE[input.tier]) throw new Error(`Unbekannte Berichtsart: ${input.tier}`);
  if (input.kind !== 'initial' && input.kind !== 'remeasure') throw new Error(`Unbekannte Art: ${input.kind}`);
  const scope = REPORT_SCOPE[input.tier];
  const cfg = hostedConfig();
  return db.transaction(async (tx) => {
    let ws: typeof workspace.$inferSelect;
    let fromCheck = false;
    let previousReportId: string | null = null;
    if (input.checkId) {
      const [c] = await tx.select().from(checkRequest).where(eq(checkRequest.id, input.checkId));
      if (!c) throw new Error('Schnell-Check nicht gefunden');
      if (c.status !== 'ready' || !c.workspaceId) throw new Error('Schnell-Check ist nicht fertig – Kauf erst nach dem Ergebnis möglich');
      // Der Check-Arbeitsbereich bleibt ein unveränderlicher Schnappschuss (auch für spätere Checks derselben Domain aus
      // dem Cache). Jeder Käufer bekommt eine eigene Kopie OHNE Mess- und Maßnahmendaten – vor der Zahlung gibt es dort
      // nichts, was der Teaser nicht ohnehin zeigt. Zeile sperren: zwei Käufe gleichzeitig legen nur eine Kopie an.
      const [src] = await tx.select().from(workspace).where(eq(workspace.id, c.workspaceId)).for('update');
      // derselbe Käufer kauft erneut aus diesem Check → seine Kopie weiterverwenden
      const [mine] = await tx.select({ w: workspace }).from(report)
        .innerJoin(workspace, eq(workspace.id, report.workspaceId))
        .innerJoin(workspaceMember, and(eq(workspaceMember.workspaceId, workspace.id), eq(workspaceMember.userId, input.userId), eq(workspaceMember.role, 'owner')))
        .where(and(eq(report.checkId, c.id), eq(report.userId, input.userId), eq(workspace.hostedKind, 'customer')))
        .orderBy(desc(report.createdAt)).limit(1);
      if (mine) {
        ws = mine.w;
      } else {
        if (!src || src.hostedKind !== 'check') throw new Error('Schnell-Check-Daten nicht mehr vorhanden');
        ws = await copyWorkspace(tx, src);
        await tx.insert(workspaceMember).values({ workspaceId: ws.id, userId: input.userId, role: 'owner' });
        fromCheck = true;
      }
      // vor dem Kauf auf der Check-Seite bearbeitete Fragen übernehmen (nur solange in der Kopie nichts gemessen wurde)
      if (c.prompts && (fromCheck || await questionsReplaceable(tx, ws.id))) await applyCheckQuestions(tx, ws.id, c.prompts);
    } else if (input.workspaceId) {
      const [w] = await tx.select().from(workspace).where(eq(workspace.id, input.workspaceId));
      if (!w) throw new Error('Arbeitsbereich nicht gefunden');
      if (w.hostedKind !== 'customer') throw new Error('Berichte nur in Kunden-Arbeitsbereichen');
      ws = w;
    } else {
      throw new Error('checkId oder workspaceId fehlt');
    }
    if (input.kind === 'remeasure') {
      const [prev] = await tx.select({ id: report.id }).from(report)
        .where(and(eq(report.workspaceId, ws.id), eq(report.status, 'ready'), eq(report.tier, input.tier))).orderBy(desc(report.readyAt)).limit(1);
      if (!prev) throw new Error('Nachmessung braucht einen fertigen Bericht');
      previousReportId = prev.id;
    }
    // Messumfang und Budget je Berichtsart
    [ws] = await tx.update(workspace).set({
      engines: scope.engines, repetitions: scope.repetitions, scheduleEnabled: false,
      monthlyBudgetUsd: String(Math.max(Number(ws.monthlyBudgetUsd) || 0, cfg.reportBudgetUsd[input.tier])),
    }).where(eq(workspace.id, ws.id)).returning();
    if (fromCheck) {
      // Wettbewerber auf die Grenze der Berichtsart kürzen (nur frisch übernommene/kopierte Check-Daten)
      const comps = await tx.select({ id: brand.id }).from(brand).where(and(eq(brand.workspaceId, ws.id), eq(brand.isOwn, false))).orderBy(asc(brand.createdAt));
      const extra = comps.slice(scope.competitors).map((b) => b.id);
      if (extra.length) await tx.delete(brand).where(inArray(brand.id, extra));
    }
    // Doppelkauf: ältere offene Checkouts desselben Nutzers für denselben Check bzw. Arbeitsbereich + Art abbrechen
    await tx.update(report).set({ status: 'canceled' }).where(and(
      eq(report.userId, input.userId), eq(report.tier, input.tier), eq(report.kind, input.kind), eq(report.status, 'pending_payment'),
      input.checkId ? eq(report.checkId, input.checkId) : eq(report.workspaceId, ws.id),
    ));
    const [r] = await tx.insert(report).values({
      workspaceId: ws.id, userId: input.userId, tier: input.tier, kind: input.kind, status: 'pending_payment', previousReportId,
      checkId: input.checkId ?? null, paymentProvider: input.provider, amountCents: input.amountCents,
      b2bConfirmedAt: input.b2bConfirmedAt, termsAcceptedAt: input.termsAcceptedAt, termsVersion: input.termsVersion,
    }).returning({ id: report.id });
    return { reportId: r.id, workspaceId: ws.id, slug: ws.slug };
  });
}

export async function attachCheckoutSession(reportId: string, sessionId: string): Promise<void> {
  // auch an einen inzwischen abgebrochenen Bericht (Doppelklick): wird die Session doch bezahlt, findet der Webhook ihn
  await db.update(report).set({ checkoutSessionId: sessionId }).where(and(eq(report.id, reportId), inArray(report.status, ['pending_payment', 'canceled']), isNull(report.checkoutSessionId)));
}

/** Zahlung bestätigt (nur aus dem Webhook bzw. Fake-Checkout), danach Auto-Start. Idempotent: gleiche Session erneut → already: true. */
/**
 * Check-Fragen dürfen die Fragen eines Arbeitsbereichs nur ersetzen, solange dort nichts gemessen und kein anderer
 * Bericht bezahlt ist – sonst würde z. B. ein zweiter Kauf aus demselben Check die 60 Fragen eines wartenden
 * Strategieberichts durch 20 ersetzen.
 */
async function questionsReplaceable(tx: Pick<typeof db, 'select' | '$count'>, workspaceId: string): Promise<boolean> {
  if (await tx.$count(collection, eq(collection.workspaceId, workspaceId))) return false;
  return !(await tx.$count(report, and(eq(report.workspaceId, workspaceId), inArray(report.status, ['paid', 'measuring', 'ready']))));
}

export async function markReportPaid(input: { sessionId: string; paymentIntentId?: string | null; invoiceId?: string | null; amountCents?: number | null }): Promise<{ reportId: string; already: boolean } | null> {
  const res = await db.transaction(async (tx) => {
    const [r] = await tx.select().from(report).where(eq(report.checkoutSessionId, input.sessionId)).for('update');
    if (!r) return null;
    if (!['pending_payment', 'canceled'].includes(r.status)) return { r, already: true };
    // Fragen, die nach dem Öffnen des Checkouts auf der Check-Seite noch geändert wurden, jetzt übernehmen (Check-Zeile
    // sperren, damit keine Änderung dazwischenrutscht; ab „paid“ ist die Check-Seite gesperrt)
    if (r.checkId && r.kind === 'initial') {
      const [c] = await tx.select({ prompts: checkRequest.prompts }).from(checkRequest).where(eq(checkRequest.id, r.checkId)).for('update');
      if (c?.prompts && await questionsReplaceable(tx, r.workspaceId)) await applyCheckQuestions(tx, r.workspaceId, c.prompts);
    }
    await tx.update(report).set({
      status: 'paid', paidAt: new Date(), paymentIntentId: input.paymentIntentId ?? r.paymentIntentId,
      invoiceId: input.invoiceId ?? r.invoiceId, ...(input.amountCents != null && { amountCents: input.amountCents }), error: null,
    }).where(eq(report.id, r.id));
    return { r, already: false };
  });
  if (!res) return null;
  const { r, already } = res;
  if (!already) {
    const amount = input.amountCents ?? r.amountCents;
    await trackEvent(r.kind === 'remeasure' ? 'remeasure_paid' : 'report_paid', { reportId: r.id, workspaceId: r.workspaceId, userId: r.userId, checkId: r.checkId ?? undefined, props: { tier: r.tier, amountCents: amount } });
    const [own] = await db.select({ domains: brand.domains }).from(brand).where(and(eq(brand.workspaceId, r.workspaceId), eq(brand.isOwn, true))).limit(1);
    void notifyOps(`Kauf: ${TIER_LABEL.de[r.tier as ReportTier] ?? r.tier}${r.kind === 'remeasure' ? ' (Nachmessung)' : ''}, ${euro(amount)}${own?.domains[0] ? `, ${own.domains[0]}` : ''}`);
    // Messung sofort starten (Strategiebericht: erst nach den Zusatzfragen im Worker). Wirft nie; ein doppelter Webhook
    // landet oben bei already: true, und der Start beansprucht den Bericht ohnehin nur einmal.
    await autoStartReport(r.id);
  }
  return { reportId: r.id, already };
}

export async function markReportCanceled(sessionId: string): Promise<void> {
  await db.update(report).set({ status: 'canceled' }).where(and(eq(report.checkoutSessionId, sessionId), eq(report.status, 'pending_payment')));
}

export async function markReportRefunded(paymentIntentId: string): Promise<void> {
  const rows = await db.update(report).set({ status: 'refunded' })
    .where(and(eq(report.paymentIntentId, paymentIntentId), inArray(report.status, ['paid', 'measuring', 'ready']))).returning({ id: report.id, tier: report.tier, amount: report.amountCents });
  for (const r of rows) void notifyOps(`Erstattung: ${TIER_LABEL.de[r.tier as ReportTier] ?? r.tier}, ${euro(r.amount)}`);
}

/** Strategiebericht: es fehlen noch Fragen (werden nach Zahlung im Worker erzeugt). */
async function promptsMissing(r: Report): Promise<number> {
  if (r.tier !== 'strategy' || r.kind !== 'initial' || r.promptsGeneratedAt) return 0;
  const n = await db.$count(prompt, and(eq(prompt.workspaceId, r.workspaceId), eq(prompt.active, true)));
  return Math.max(0, REPORT_SCOPE.strategy.prompts - n);
}

export type StartResult = { ok: true } | { error: string };

/** Messung eines bezahlten Berichts starten – nur owner/admin, keine aktive Messung, Tagesbudget ok (Fallback-Knopf). */
export async function startReport(reportId: string, userId: string): Promise<StartResult> {
  const [r] = await db.select().from(report).where(eq(report.id, reportId));
  if (!r) return { error: 'not_found' };
  const [m] = await db.select({ role: workspaceMember.role }).from(workspaceMember)
    .where(and(eq(workspaceMember.workspaceId, r.workspaceId), eq(workspaceMember.userId, userId)));
  if (!m || (m.role !== 'owner' && m.role !== 'admin')) return { error: 'forbidden' };
  if (r.status !== 'paid') return { error: 'wrong_state' };
  if ((await promptsMissing(r)) > 0 && !r.error) return { error: 'preparing' };
  return launchReport(r, userId, false);
}

/** Gemeinsamer Start (Knopf und Auto-Start): Plan aus den Fragen, Budget-Gate, Bericht beanspruchen, Messung anlegen. */
async function launchReport(r: Report, actorId: string, auto: boolean): Promise<StartResult> {
  if (await hasActiveCollection(r.workspaceId)) return { error: 'measurement_active' };
  const scope = REPORT_SCOPE[r.tier as ReportTier];
  if (!scope) return { error: 'wrong_state' };

  let promptIds: string[];
  let engines = scope.engines;
  if (r.kind === 'remeasure') {
    const [prev] = r.previousReportId ? await db.select({ collectionId: report.collectionId }).from(report).where(eq(report.id, r.previousReportId)) : [];
    const [pc] = prev?.collectionId ? await db.select({ plan: collection.plan }).from(collection).where(eq(collection.id, prev.collectionId)) : [];
    const prevPlan = parseCollectionPlan(pc?.plan);
    promptIds = prevPlan.promptIds ?? [];
    if (!promptIds.length) return { error: 'previous_missing' };
    // gleiche KI-Suchen wie der Vorbericht (Vorher-nachher-Vergleich): Berichte von vor der Aufnahme von Perplexity
    // werden ohne Perplexity nachgemessen
    if (prevPlan.engines?.length) engines = prevPlan.engines;
  } else {
    promptIds = (await db.select({ id: prompt.id }).from(prompt).where(and(eq(prompt.workspaceId, r.workspaceId), eq(prompt.active, true)))
      .orderBy(asc(prompt.createdAt)).limit(scope.prompts)).map((p) => p.id);
    if (!promptIds.length) return { error: 'no_prompts' };
    // Auto-Start nur mit genug Fragen; weniger darf der Kunde selbst per Knopf bestätigen
    if (auto && promptIds.length < Math.min(REPORT_MIN_PROMPTS, scope.prompts)) return { error: 'too_few_prompts' };
  }
  const plan = { promptIds, engines, repetitions: scope.repetitions, batch: true, concurrency: REPORT_CONCURRENCY };
  const budget = await canStartMeasurement('report', estimateMeasurementUsd({ ...plan, prompts: promptIds.length }), { quiet: auto });
  if (!budget.ok) return { error: 'budget' };

  // Bericht zuerst beanspruchen (Doppelklick, doppelter Webhook, Worker parallel), dann Messung anlegen
  const claimed = await db.update(report).set({ status: 'measuring', startedAt: new Date(), error: null })
    .where(and(eq(report.id, r.id), eq(report.status, 'paid'))).returning({ id: report.id });
  if (!claimed.length) return { error: 'wrong_state' };
  try {
    const c = await createCollection(r.workspaceId, 'manual', plan);
    await db.update(report).set({ collectionId: c.id }).where(eq(report.id, r.id));
  } catch (e) {
    await db.update(report).set({ status: 'paid', startedAt: null }).where(eq(report.id, r.id));
    if (e instanceof CollectionActiveError) return { error: 'measurement_active' };
    throw e;
  }
  await trackEvent('report_started', { reportId: r.id, workspaceId: r.workspaceId, userId: actorId, props: { tier: r.tier, kind: r.kind, prompts: promptIds.length, auto } });
  return { ok: true };
}

/** Präfix in report.error für einen gescheiterten Auto-Start (Bericht bleibt paid, der Startknopf ist der Rückfall). */
export const AUTOSTART_ERROR = 'autostart|';
/** Diese Gründe erledigen sich von selbst – der Worker versucht den Auto-Start dann erneut. */
export const AUTOSTART_RETRY = ['budget', 'measurement_active'] as const;
/** Auto-Start, den der Webhook verpasst hat (Absturz dazwischen): so lange nach der Zahlung holt der Worker ihn nach. */
export const AUTOSTART_GRACE_MS = 2 * 60 * 1000;
/** Ältere bezahlte Berichte startet der Worker nicht ungefragt nach … */
export const AUTOSTART_MAX_AGE_MS = 7 * DAY_MS;
/** … und nie Käufe von vor der Einführung des Auto-Starts (diese Kunden starten im alten Ablauf selbst). */
export const AUTOSTART_SINCE = new Date('2026-11-07T21:00:00Z');

/**
 * Messung nach der Zahlung automatisch starten (Fake-Checkout, Stripe-Webhook, Worker nach den Zusatzfragen).
 * Ohne Rechteprüfung – der Käufer hat bezahlt. Wirft nie. Scheitert der Start, bleibt der Bericht `paid` mit
 * `autostart|<grund>` in report.error (Seite zeigt den Grund und den Startknopf); Ops und Funnel erfahren es einmal je Grund.
 */
export async function autoStartReport(reportId: string, log: (m: string) => void = () => {}): Promise<StartResult> {
  let r: Report | undefined;
  try {
    [r] = await db.select().from(report).where(eq(report.id, reportId));
    if (!r || r.status !== 'paid') return { error: 'wrong_state' };
    // Strategiebericht: erst die Zusatzfragen (auch nicht, wenn sie gescheitert sind – dann entscheidet der Kunde)
    if ((await promptsMissing(r)) > 0) return { error: 'preparing' };
    const res = await launchReport(r, r.userId, true);
    if ('ok' in res) {
      await trackEvent('report_autostarted', { reportId: r.id, workspaceId: r.workspaceId, userId: r.userId, props: { tier: r.tier, kind: r.kind, retry: !!r.error } });
      log(`Bericht ${r.id}: Messung automatisch gestartet`);
      return res;
    }
    if (res.error !== 'wrong_state') await autoStartFailed(r, res.error, log);
    return res;
  } catch (e) {
    log(`Bericht ${reportId}: Auto-Start – Fehler ${(e as Error)?.stack ?? e}`);
    if (r) await autoStartFailed(r, 'error', log).catch(() => {});
    return { error: 'error' };
  }
}

async function autoStartFailed(r: Report, reason: string, log: (m: string) => void) {
  const error = `${AUTOSTART_ERROR}${reason}`;
  // nur beim ersten Mal je Grund melden (der Worker versucht budget/measurement_active wiederholt)
  const changed = await db.update(report).set({ error })
    .where(and(eq(report.id, r.id), eq(report.status, 'paid'), sql`${report.error} is distinct from ${error}`)).returning({ id: report.id });
  if (!changed.length) return;
  log(`Bericht ${r.id}: Auto-Start nicht möglich (${reason})`);
  await trackEvent('report_autostart_failed', { reportId: r.id, workspaceId: r.workspaceId, userId: r.userId, props: { tier: r.tier, kind: r.kind, reason } });
  // eine laufende Messung im selben Arbeitsbereich ist kein Fehler: der Bericht startet danach von selbst
  if (reason === 'measurement_active') return;
  const info = await wsInfo(r.workspaceId);
  const what = reason === 'budget' ? 'Tagesbudget erreicht, startet automatisch neu' : reason === 'too_few_prompts' ? 'zu wenige Fragen, Kunde muss selbst starten' : `${reason}, Kunde sieht den Startknopf`;
  void notifyOps(`Auto-Start fehlgeschlagen: ${TIER_LABEL.de[r.tier as ReportTier] ?? r.tier}${r.kind === 'remeasure' ? ' (Nachmessung)' : ''}${info.domain ? `, ${info.domain}` : ''} – ${what} (Bericht ${r.id})`);
}

// ---------------------------------------------------------------------------
// Worker
// ---------------------------------------------------------------------------

export interface ProcessReportsOptions {
  log?: (m: string) => void;
  shouldStop?: () => boolean;
  /** PDF-Erzeugung (aus @askmetry/report; vom Worker übergeben – core importiert das Paket nicht) */
  renderPdf?: (reportId: string) => Promise<Buffer>;
  /** KI für die Zusatzfragen des Strategieberichts (Tests) */
  ask?: DiscoveryAsker;
  now?: Date;
}

const reportUrl = (slug: string, id: string) => `${publicUrl()}/w/${slug}/bericht/${id}`;

async function wsInfo(workspaceId: string) {
  const [ws] = await db.select({ slug: workspace.slug, language: workspace.language, name: workspace.name }).from(workspace).where(eq(workspace.id, workspaceId));
  const [own] = await db.select({ name: brand.name, domains: brand.domains }).from(brand).where(and(eq(brand.workspaceId, workspaceId), eq(brand.isOwn, true))).limit(1);
  return { slug: ws?.slug ?? '', lang: (ws?.language === 'en' ? 'en' : 'de') as Lang, brandName: own?.name ?? ws?.name ?? '', domain: own?.domains[0] ?? '' };
}

async function failReport(r: Report, error: string, log: (m: string) => void) {
  await db.update(report).set({ status: 'failed', error: error.slice(0, 1000) }).where(eq(report.id, r.id));
  const info = await wsInfo(r.workspaceId);
  log(`Bericht ${r.id}: fehlgeschlagen – ${error}`);
  void notifyOps(`Bericht fehlgeschlagen: ${TIER_LABEL.de[r.tier as ReportTier] ?? r.tier}${info.domain ? `, ${info.domain}` : ''} – ${error.slice(0, 200)}`);
}

async function finishReport(r: Report, opts: ProcessReportsOptions, log: (m: string) => void) {
  const st = await measurementState(r.collectionId);
  if (st.state === 'running') return;
  if (st.state === 'failed') return failReport(r, `Messung: ${st.error}`, log);
  if (!opts.renderPdf) { log(`Bericht ${r.id}: Messung fertig, aber kein PDF-Renderer verfügbar (@askmetry/report) – wartet`); return; }
  let pdf: Buffer;
  try {
    pdf = await opts.renderPdf(r.id);
    if (!pdf?.length) throw new Error('leeres PDF');
  } catch (e) {
    const n = (pdfAttempts.get(r.id) ?? 0) + 1;
    pdfAttempts.set(r.id, n);
    log(`Bericht ${r.id}: PDF-Erzeugung fehlgeschlagen (Versuch ${n}/${PDF_MAX_ATTEMPTS}) – ${errText(e)}`);
    if (n >= PDF_MAX_ATTEMPTS) { pdfAttempts.delete(r.id); await failReport(r, `PDF: ${errText(e)}`, log); }
    return;
  }
  pdfAttempts.delete(r.id);
  const col = st.collection;
  const [g] = await db.select({ t: sql<string>`coalesce(sum(${recommendationGeneration.costUsd}), 0)` }).from(recommendationGeneration).where(eq(recommendationGeneration.collectionId, col.id));
  const cost = Number(col.costUsd) + Number(g?.t ?? 0);
  const now = new Date();
  const became = await db.transaction(async (tx) => {
    const data = pdf.toString('base64');
    await tx.insert(reportFile).values({ reportId: r.id, data, bytes: pdf.length, contentType: 'application/pdf' })
      .onConflictDoUpdate({ target: reportFile.reportId, set: { data, bytes: pdf.length, createdAt: now } });
    return tx.update(report).set({ status: 'ready', readyAt: now, pdfGeneratedAt: now, costUsd: cost.toFixed(4), error: null })
      .where(and(eq(report.id, r.id), eq(report.status, 'measuring'))).returning({ id: report.id });
  });
  if (!became.length) return;
  // Dauer bezahlt → fertig (und Messbeginn → fertig) in Minuten, für die Funnel-Kennzahlen
  const mins = (from: Date | null) => (from ? Math.round((now.getTime() - from.getTime()) / 60_000) : undefined);
  await trackEvent('report_ready', { reportId: r.id, workspaceId: r.workspaceId, userId: r.userId, props: {
    tier: r.tier, kind: r.kind, costUsd: Number(cost.toFixed(4)), paidToReadyMin: mins(r.paidAt), startedToReadyMin: mins(r.startedAt),
  } });
  log(`Bericht ${r.id}: fertig (${pdf.length} Byte PDF, ${cost.toFixed(4)} $)`);
}

/**
 * Kern des Ergebnisses für die Berichtsmail: Score (wie im Bericht: Anteil der Antworten mit Nennung), „in X von Y“ und der
 * Titel der wichtigsten Maßnahme. Fehlt etwas (alte Daten, Ladefehler), bleibt die Mail ohne diese Zeilen – sie geht trotzdem raus.
 */
async function mailFacts(r: Report, lang: 'de' | 'en'): Promise<{ result?: { score: number; mentioned: number; responses: number }; firstAction?: string; simulated?: boolean }> {
  if (!r.collectionId) return {};
  try {
    const o = overviewFrom(await loadRecData(r.workspaceId, r.collectionId));
    // dieselbe Maßnahme wie an erster Stelle im PDF: Maßnahmen dieser Messung (wie loadReportInput), Auswahl über den
    // gemeinsamen Helfer. Gibt es zu dieser Messung keine gespeicherten (das PDF rechnet dann aus den Regeln), entfällt die Zeile.
    const recs = await db.select().from(recommendation)
      .where(and(eq(recommendation.workspaceId, r.workspaceId), eq(recommendation.lastCollectionId, r.collectionId)));
    const first = firstTopRecommendation(recs);
    const [mock] = await db.select({ id: run.id }).from(run).where(and(eq(run.collectionId, r.collectionId), eq(run.model, 'mock'))).limit(1);
    return {
      ...(o ? { result: { score: Math.round(o.own.rate * 100), mentioned: o.own.named, responses: o.responses } } : {}),
      ...(first ? { firstAction: localizeRec(first, lang).title } : {}),
      simulated: !!mock,
    };
  } catch (e) {
    console.error(`[hosted] Bericht ${r.id}: Kennzahlen für die Mail nicht geladen – ${errText(e)}`);
    return {};
  }
}

async function emailReport(r: Report, log: (m: string) => void) {
  const [u] = await db.select({ email: user.email }).from(user).where(eq(user.id, r.userId));
  const [f] = await db.select().from(reportFile).where(eq(reportFile.reportId, r.id));
  if (!u?.email || !f) { log(`Bericht ${r.id}: Mail nicht möglich (${!u ? 'Käufer fehlt' : 'PDF fehlt'})`); return; }
  const info = await wsInfo(r.workspaceId);
  const tierLabel = TIER_LABEL[info.lang][r.tier as ReportTier] ?? r.tier;
  try {
    await sendMail({
      to: u.email,
      ...mailTemplates.reportReady({ lang: info.lang, brandName: info.brandName, tierLabel, reportUrl: reportUrl(info.slug, r.id), remeasure: r.kind === 'remeasure', ...(await mailFacts(r, info.lang)) }),
      attachments: [{ filename: `askmetry-${(info.domain || 'bericht').replace(/[^a-z0-9.-]/gi, '')}-${r.readyAt?.toISOString().slice(0, 10) ?? 'bericht'}.pdf`, content: Buffer.from(f.data, 'base64'), contentType: f.contentType }],
    });
  } catch (e) {
    const n = (mailAttempts.get(r.id) ?? 0) + 1;
    mailAttempts.set(r.id, n);
    log(`Bericht ${r.id}: Mail an ${maskEmail(u.email)} fehlgeschlagen (Versuch ${n}/${MAIL_MAX_ATTEMPTS}) – ${errText(e)}`);
    if (n === MAIL_MAX_ATTEMPTS) void notifyOps(`Bericht-Mail nach ${n} Versuchen nicht versendet (Bericht ${r.id}) – PDF liegt im Konto`);
    return;
  }
  mailAttempts.delete(r.id);
  await db.update(report).set({ emailedAt: new Date() }).where(eq(report.id, r.id));
  await trackEvent('report_emailed', { reportId: r.id, workspaceId: r.workspaceId, userId: r.userId });
}

async function remind(r: Report, log: (m: string) => void) {
  // einmalig: sofort vermerken (auch wenn übersprungen)
  const claimed = await db.update(report).set({ remindedAt: new Date() }).where(and(eq(report.id, r.id), isNull(report.remindedAt))).returning({ id: report.id });
  if (!claimed.length) return;
  // schon eine neuere Messung gekauft? Dann keine Erinnerung
  const newer = await db.$count(report, and(eq(report.workspaceId, r.workspaceId), ne(report.id, r.id), inArray(report.status, ['paid', 'measuring', 'ready']), sql`${report.createdAt} > ${r.readyAt}`));
  if (newer) return;
  const [u] = await db.select({ email: user.email }).from(user).where(eq(user.id, r.userId));
  if (!u?.email || (await isOptedOut(u.email))) return;
  const info = await wsInfo(r.workspaceId);
  try {
    await sendMail({ to: u.email, ...mailTemplates.remeasureReminder({ lang: info.lang, brandName: info.brandName, buyUrl: `${publicUrl()}/w/${info.slug}/berichte?nachmessung=${r.id}`, optOutUrl: optOutUrl(u.email), readyAt: r.readyAt! }) });
  } catch (e) {
    log(`Bericht ${r.id}: Erinnerung an ${maskEmail(u.email)} fehlgeschlagen – ${errText(e)}`);
    return;
  }
  await trackEvent('remeasure_reminded', { reportId: r.id, workspaceId: r.workspaceId, userId: r.userId });
}

/** Worker: Zusatzfragen (Strategie) → Auto-Start → fertige Messungen → PDF → ready → Mail; Erinnerungen nach 8 Wochen. */
export async function processReports(opts: ProcessReportsOptions = {}): Promise<void> {
  const log = opts.log ?? (() => {});
  const stop = opts.shouldStop ?? (() => false);
  const step = async (r: Report, what: string, fn: () => Promise<unknown>) => {
    try { await fn(); } catch (e) { log(`Bericht ${r.id}: ${what} – Fehler ${(e as Error)?.stack ?? e}`); }
  };
  // 1. Strategiebericht: 40 weitere Fragen nach der Zahlung (einmal; Fehler → report.error, Start trotzdem möglich)
  for (const r of await db.select().from(report).where(and(eq(report.status, 'paid'), eq(report.tier, 'strategy'), eq(report.kind, 'initial'), isNull(report.error)))) {
    if (stop()) return;
    const missing = await promptsMissing(r);
    if (!missing) continue;
    await step(r, 'Zusatzfragen', async () => {
      try {
        // Themen, die der Kunde vor dem Kauf auf der Check-Seite festgelegt hat
        const [c] = r.checkId ? await db.select({ topics: checkRequest.topics }).from(checkRequest).where(eq(checkRequest.id, r.checkId)) : [];
        const g = await generateMorePrompts(r.workspaceId, missing, c?.topics?.length ? c.topics : undefined, { ask: opts.ask });
        await db.update(report).set({ promptsGeneratedAt: new Date() }).where(eq(report.id, r.id));
        log(`Bericht ${r.id}: ${g.created} Zusatzfragen in ${g.topics.length} Themen (${g.costUsd.toFixed(4)} $)`);
      } catch (e) {
        await db.update(report).set({ error: `prompts|${errText(e)}` }).where(eq(report.id, r.id));
        void notifyOps(`Zusatzfragen für Strategiebericht fehlgeschlagen: ${errText(e).slice(0, 200)}`);
        throw e;
      }
      // direkt weiter: Messung automatisch starten
      await autoStartReport(r.id, log);
    });
  }
  // 1b. Auto-Start nachholen: verpasst (Absturz zwischen Zahlung und Start) oder Grund erledigt sich (Budget, laufende Messung)
  const now = opts.now ?? new Date();
  const retryErrors = AUTOSTART_RETRY.map((x) => `${AUTOSTART_ERROR}${x}`);
  let budgetStarted = false;
  for (const r of await db.select().from(report).where(and(
    eq(report.status, 'paid'), gte(report.paidAt, new Date(Math.max(now.getTime() - AUTOSTART_MAX_AGE_MS, AUTOSTART_SINCE.getTime()))),
    or(and(isNull(report.error), lte(report.paidAt, new Date(now.getTime() - AUTOSTART_GRACE_MS))), inArray(report.error, retryErrors)),
  )).orderBy(asc(report.paidAt))) {
    if (stop()) return;
    // nach Budget-Sperre höchstens einen Bericht je Durchlauf starten: Kosten zählen erst nach den Runs, sonst liefen
    // nach Mitternacht alle wartenden gleichzeitig los und rissen das neue Tagesbudget
    if (r.error === `${AUTOSTART_ERROR}budget` && budgetStarted) continue;
    let res: StartResult | undefined;
    await step(r, 'Auto-Start', async () => { res = await autoStartReport(r.id, log); });
    if (r.error === `${AUTOSTART_ERROR}budget` && res && 'ok' in res) budgetStarted = true;
  }
  // 2. laufende Messungen fertigstellen
  for (const r of await db.select().from(report).where(eq(report.status, 'measuring')).orderBy(asc(report.startedAt))) {
    if (stop()) return;
    await step(r, 'Fertigstellen', () => finishReport(r, opts, log));
  }
  // 3. Mail mit PDF (wiederholt sich nach Versandfehlern)
  for (const r of await db.select().from(report).where(and(eq(report.status, 'ready'), isNull(report.emailedAt), isNotNull(report.pdfGeneratedAt)))) {
    if (stop()) return;
    if ((mailAttempts.get(r.id) ?? 0) >= MAIL_MAX_ATTEMPTS) continue;
    await step(r, 'Mail', () => emailReport(r, log));
  }
  // 4. Erinnerung an die Nachmessung
  const due = new Date(now.getTime() - REMEASURE_REMINDER_DAYS * DAY_MS);
  for (const r of await db.select().from(report).where(and(eq(report.status, 'ready'), isNull(report.remindedAt), lte(report.readyAt, due)))) {
    if (stop()) return;
    await step(r, 'Erinnerung', () => remind(r, log));
  }
}

// ---------------------------------------------------------------------------
// Ansichten
// ---------------------------------------------------------------------------

/** Fehlertext nur als Schlüssel nach außen (Details stehen im Log), siehe ReportView.error. */
export function reportErrorKey(r: { status: string; error: string | null }): string | null {
  if (!r.error) return null;
  if (r.error.startsWith('prompts|')) return 'prompts_failed';
  if (r.status === 'failed') return 'failed';
  if (r.status === 'paid' && r.error.startsWith(AUTOSTART_ERROR)) {
    const reason = r.error.slice(AUTOSTART_ERROR.length);
    return reason === 'budget' ? 'autostart_budget' : reason === 'measurement_active' ? 'autostart_queued'
      : reason === 'too_few_prompts' ? 'autostart_too_few' : 'autostart_failed';
  }
  return null;
}

async function toView(r: Report): Promise<ReportView> {
  const hasPdf = (await db.$count(reportFile, eq(reportFile.reportId, r.id))) > 0;
  const preparing = r.status === 'paid' && !r.error && (await promptsMissing(r)) > 0;
  const live = r.status === 'measuring' || r.status === 'paid';
  const [u] = live ? await db.select({ email: user.email }).from(user).where(eq(user.id, r.userId)) : [];
  return {
    id: r.id, workspaceId: r.workspaceId, tier: r.tier as ReportTier, kind: r.kind as ReportKind, status: r.status as ReportView['status'],
    amountCents: r.amountCents, currency: r.currency, previousReportId: r.previousReportId, collectionId: r.collectionId,
    createdAt: r.createdAt.toISOString(), paidAt: r.paidAt?.toISOString() ?? null, startedAt: r.startedAt?.toISOString() ?? null,
    readyAt: r.readyAt?.toISOString() ?? null, hasPdf, emailedAt: r.emailedAt?.toISOString() ?? null,
    // Wartegründe gelten nur, solange der Worker noch nachfasst (AUTOSTART_MAX_AGE_MS) – danach Startknopf statt „du musst nichts tun“
    error: (() => {
      const k = reportErrorKey(r);
      const stale = !r.paidAt || Date.now() - r.paidAt.getTime() > AUTOSTART_MAX_AGE_MS;
      return (k === 'autostart_budget' || k === 'autostart_queued') && stale ? 'autostart_failed' : k;
    })(),
    progress: r.status === 'measuring' && r.collectionId ? await collectionProgress(r.collectionId) : null,
    promptsPreparing: preparing,
    // bezahlt, ohne Fehler, keine Zusatzfragen offen: der Auto-Start läuft gerade (oder der Worker holt ihn gleich nach)
    autoStarting: r.status === 'paid' && !r.error && !preparing && !!r.paidAt && Date.now() - r.paidAt.getTime() < AUTOSTART_GRACE_MS * 3,
    buyerEmailMasked: maskEmail(u?.email),
  };
}

/**
 * Ergebnis des Schnell-Checks, aus dem dieser Arbeitsbereich entstanden ist (für den Hinweis in der Übersicht, warum
 * der Berichtswert abweicht). null ohne Check oder bei simulierten Checks ohne Antworten.
 */
export async function checkResultForWorkspace(workspaceId: string): Promise<{ mentioned: number; responses: number } | null> {
  const [row] = await db.select({ summary: checkRequest.summary }).from(report)
    .innerJoin(checkRequest, eq(checkRequest.id, report.checkId))
    .where(and(eq(report.workspaceId, workspaceId), isNotNull(checkRequest.summary))).orderBy(asc(report.createdAt)).limit(1);
  const s = row?.summary as { responses?: number; responsesMentioned?: number; visibility?: number } | null | undefined;
  const responses = Math.max(0, Math.floor(Number(s?.responses ?? 0)));
  if (!responses) return null;
  // ältere Checks kennen responsesMentioned nicht → wie der Teaser aus dem Anteil ableiten
  const mentioned = Math.round(Number(s?.responsesMentioned ?? (s?.visibility ?? 0) * responses));
  return { responses, mentioned: Math.min(responses, Math.max(0, Number.isFinite(mentioned) ? mentioned : 0)) };
}

/** Berichte eines Arbeitsbereichs, neueste zuerst (ohne abgebrochene Checkouts). Berechtigung prüft der Aufrufer. */
export async function reportsForWorkspace(workspaceId: string): Promise<ReportView[]> {
  const rows = await db.select().from(report).where(and(eq(report.workspaceId, workspaceId), ne(report.status, 'canceled'))).orderBy(desc(report.createdAt));
  return Promise.all(rows.map(toView));
}

/** Ein Bericht (Berechtigung prüft der Aufrufer über workspaceId). */
export async function getReport(reportId: string): Promise<ReportView | null> {
  if (!/^[0-9a-f-]{36}$/i.test(reportId)) return null;
  const [r] = await db.select().from(report).where(eq(report.id, reportId));
  return r ? toView(r) : null;
}

/** PDF eines Berichts (nur Daten; Berechtigung prüft der Aufrufer) */
export async function getReportPdf(reportId: string): Promise<{ data: Buffer; contentType: string } | null> {
  if (!/^[0-9a-f-]{36}$/i.test(reportId)) return null;
  const [f] = await db.select().from(reportFile).where(eq(reportFile.reportId, reportId));
  return f ? { data: Buffer.from(f.data, 'base64'), contentType: f.contentType } : null;
}
