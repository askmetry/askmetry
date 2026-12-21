import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { domainsWithLogo } from '@askmetry/core';
import { CHECK_SCOPE, publicUrl, REPORT_SCOPE, TOPICS } from '@askmetry/core/hosted/config';
import { engineName, scoreVerdict } from '@askmetry/core/present';
import type { CheckView } from '@askmetry/core/hosted/types';
import { AutoRefresh } from '@/components/auto-refresh';
import { BrandMark } from '@/components/brand-mark';
import { BuyOptions } from '@/components/check/buy-options';
import { LockedPreview } from '@/components/check/locked-preview';
import { StickyBuyBar } from '@/components/check/sticky-buy-bar';
import { WhyItMatters } from '@/components/check/why-it-matters';
import { CopyButton } from '@/components/copy-button';
import { formatEuro } from '@/components/marketing/format';
import { priceInfo } from '@/lib/billing/price';
import { CheckNotifyForm } from '@/components/check/email-form';
import { Findings } from '@/components/check/findings';
import { CheckListEditor } from '@/components/check/list-editor';
import { LiveFeed } from '@/components/check/live-feed';
import { TeaserRecCard } from '@/components/check/teaser-rec';
import { PublicShell } from '@/components/public-shell';
import { Hint } from '@/components/ui';
import { ScoreRing } from '@/components/viz';
import { toneColor } from '@/components/viz-style';
import { getCheckView, hasVisibleProgress, markCheckProgressSeen, markResultViewed } from '@/lib/hosted/data';
import { contactEmail, isHosted } from '@/lib/hosted/server';
import { agentSteps, cleanDomain, elapsedText, headCopy, headCounts, lockedPreview, refreshSeconds, scoreBand, visibilityEstimate, type AgentStep } from '@/lib/hosted/teaser';
import { getI18n, getT } from '@/lib/i18n/server';

const TOKEN_RE = /^[A-Za-z0-9_-]{16,128}$/;
type Props = { params: Promise<{ token: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = (await getT()).check;
  const { token } = await params;
  const view = isHosted() && TOKEN_RE.test(token) ? await getCheckView(token) : null;
  // Token = Zugang: nie indexieren, nie als Referrer an verlinkte Seiten weitergeben
  return { title: view ? t.metaTitleFor(view.domain) : t.metaTitle, robots: { index: false, follow: false }, referrer: 'no-referrer' };
}

export default async function CheckPage({ params, searchParams }: Props) {
  if (!isHosted()) notFound();
  const { token } = await params;
  if (!TOKEN_RE.test(token)) notFound();
  const view = await getCheckView(token);
  if (!view) notFound();
  const sp = await searchParams;
  const refresh = refreshSeconds(view.status);
  const verified = one(sp.bestaetigt) === '1';
  const verifyError = one(sp.fehler) || null;
  // Funnel: erster sichtbarer Zwischenstand (einmal je Check; Zeit seit Start)
  if (!view.progressSeen && hasVisibleProgress(view)) await markCheckProgressSeen(token, view.status === 'discovering' ? 'brand' : view.status).catch(() => {});
  return (
    <PublicShell width={view.status === 'ready' ? 'max-w-[880px]' : 'max-w-[640px]'}>
      {refresh && <AutoRefresh seconds={refresh} />}
      {view.status === 'ready' && view.summary ? <Teaser view={view} canceled={one(sp.checkout) === 'canceled'} verified={verified} verifyError={verifyError} />
        : ['failed', 'blocked'].includes(view.status) ? <Problem view={view} />
        : <Waiting view={view} verified={verified} verifyError={verifyError} />}
    </PublicShell>
  );
}

/** Symbol eines Schritts: Haken (erledigt), drehender Ring (läuft), leerer Kreis (kommt noch). */
function StepIcon({ state }: { state: AgentStep['state'] }) {
  if (state === 'done') {
    return (
      <span aria-hidden className="flex size-6 shrink-0 items-center justify-center rounded-full bg-accent text-accent-fg">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
      </span>
    );
  }
  if (state === 'current') {
    return (
      <span aria-hidden className="relative flex size-6 shrink-0 items-center justify-center">
        <span className="absolute inset-0 rounded-full border-2 border-accent/25" />
        <span className="agent-spin absolute inset-0 rounded-full border-2 border-transparent border-t-accent" />
        <span className="size-2 rounded-full bg-accent" />
      </span>
    );
  }
  return <span aria-hidden className="size-6 shrink-0 rounded-full border-2 border-border" />;
}

/** Checkliste des Agenten: jeder Schritt spiegelt einen echten Zustand (siehe agentSteps). */
async function AgentChecklist({ view }: { view: CheckView }) {
  const { t } = await getI18n();
  const a = t.check.agent;
  const steps = agentSteps(view);
  const detail = (s: AgentStep): string | null => {
    const d = s.detail;
    if (!d) return null;
    if (d.kind === 'brand') return d.name;
    if (d.kind === 'competitors') return a.competitorsFound(d.n);
    if (d.kind === 'questions') return a.questionsCount(d.n);
    return a.answered(d.done, d.total);
  };
  return (
    <ol className="divide-y divide-border/70" aria-label={a.listLabel} data-testid="agent-checklist">
      {steps.map((s) => {
        const d = detail(s);
        return (
          <li key={s.key} data-step={s.key} data-state={s.state} aria-current={s.state === 'current' ? 'step' : undefined}
            className="flex items-center gap-3.5 py-3">
            <StepIcon state={s.state} />
            <span className={`min-w-0 flex-1 text-[15px] ${s.state === 'todo' ? 'text-muted' : s.state === 'current' ? 'font-semibold' : ''}`}>
              {a.steps[s.key]}
              <span className="sr-only"> – {s.state === 'done' ? a.stateDone : s.state === 'current' ? a.stateCurrent : a.stateTodo}</span>
            </span>
            {d && (
              <span className={`max-w-[45%] truncate text-right text-sm tabular-nums ${s.state === 'current' ? 'text-fg' : 'text-muted'}`} title={d}>{d}</span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

async function Waiting({ view, verified, verifyError }: { view: CheckView; verified: boolean; verifyError: string | null }) {
  const { t } = await getI18n();
  const c = t.check;
  const verifyMsg = verifyError === 'code_expired' ? c.verify.expired : verifyError ? c.verify.invalid : null;
  const finishing = view.progress.analyzing || view.progress.recommending;
  const canNotify = ['discovering', 'queued', 'measuring', 'awaiting_email'].includes(view.status);
  return (
    <div className="space-y-6" data-testid={`check-${view.status}`}>
      {verified && <p role="status" className="rounded-xl bg-accent-soft px-4 py-3 text-sm">{c.verify.ok}</p>}
      {verifyMsg && <p role="alert" className="rounded-xl bg-subtle px-4 py-3 text-sm">{verifyMsg}</p>}
      <section aria-labelledby="agent-title" className="rounded-3xl bg-card p-6 shadow-card sm:p-8">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <p className="text-sm text-muted">{c.freeCheck} · {view.domain}</p>
          <p className="text-[13px] tabular-nums text-muted">{c.agent.elapsed(elapsedText(view.createdAt))}</p>
        </div>
        <h1 id="agent-title" className="mt-2 text-[1.5rem] font-semibold leading-tight tracking-tight">{finishing ? c.agent.titleDone : c.agent.title}</h1>
        <p className="mt-1.5 text-[15px] text-muted">{view.status === 'queued' && !view.progress.engines.length ? c.agent.queued : c.agent.text}</p>
        <div className="mt-5" aria-live="polite"><AgentChecklist view={view} /></div>
        {/* in jedem Wartezustand sichtbar (auch in der Warteschlange und mit bestätigter Adresse) */}
        <p className="mt-4 text-[13px] text-muted" data-testid="check-refresh-note">{c.agent.refresh}</p>
      </section>

      <LiveFeed view={view} />

      {canNotify && (
        <section aria-labelledby="notify-title" className="rounded-2xl bg-card p-5 shadow-card">
          <h2 id="notify-title" className="text-[15px] font-semibold">{c.notify.title}</h2>
          {!view.emailVerified && <p className="mb-3 mt-0.5 text-[13px] text-muted">{c.notify.text}</p>}
          <div className={view.emailVerified ? 'mt-2' : ''}>
            <CheckNotifyForm token={view.token} siteKey={view.turnstileSiteKey} sentTo={verifyMsg ? null : view.emailMasked} confirmed={view.emailVerified} consent={view.marketingConsent} />
          </div>
        </section>
      )}
    </div>
  );
}

async function Problem({ view }: { view: CheckView }) {
  const c = (await getT()).check.states;
  const err = view.error ?? '';
  const title = view.status === 'blocked' ? c.blockedTitle : err === 'disabled' ? c.disabledTitle : err === 'rate_limited' ? c.rateLimitedTitle : c.failedTitle;
  const text = view.status === 'blocked' ? c.blockedText : c.errors[err] ?? c.errors.generic;
  return (
    <section className="rounded-3xl bg-card p-6 text-center shadow-card sm:p-10" data-testid={`check-${view.status}`}>
      <p className="text-sm text-muted">{view.domain}</p>
      <h1 className="mt-2 text-[1.5rem] font-semibold tracking-tight">{title}</h1>
      <p className="mx-auto mt-2 max-w-md text-[15px] text-muted">{text}</p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        {view.status !== 'blocked' && <Link href="/" className="btn btn-primary">{c.retry}</Link>}
        <a href={`mailto:${contactEmail()}`} className="btn">{c.contact}</a>
      </div>
    </section>
  );
}

/**
 * Ergebnisseite. Reihenfolge (answer first, dann zum Bericht hinführen): Kopf mit einem Signal (Überschrift, Ring, große
 * Zeile) → Befunde (höchstens 2) → „Warum das zählt“ → Maßnahmen (Zahl, eine frei) → gesperrte Berichtsvorschau mit
 * Beispielseiten → Kaufoptionen → „Ergebnis per Mail sichern“ → eingeklappt Fragen und Themen → Methode.
 * Überschrift, Sätze und Empfehlung richten sich nach dem Score (headCopy).
 */
async function Teaser({ view, canceled, verified, verifyError }: { view: CheckView; canceled: boolean; verified: boolean; verifyError: string | null }) {
  const { t, f, locale } = await getI18n();
  const c = t.check.teaser;
  const s = view.summary!;
  // gleiche Kennzahl wie der Bericht (Anteil der Antworten mit Nennung), mit Spanne; zu kleine Stichprobe → kein Wert
  const est = visibilityEstimate(s, CHECK_SCOPE.minResponsesForScore);
  // Urteilswort und Band nach dem Wert, den auch der Bericht nähme (nicht nach dem grob gerundeten Anzeigewert)
  const verdict = est.reportScore !== null ? scoreVerdict(est.reportScore, locale) : null;
  const band = scoreBand(est);
  // X, Y und G aus einer Basis: „genannt in X von Y“ und „in G von Y fehlst du“ ergeben zusammen nie mehr als Y
  const counts = headCounts(est, view.findings?.gapAnswers);
  const gaps = counts.gaps;
  const top = s.topCompetitor?.name ? s.topCompetitor : null;
  const copy = headCopy(band, gaps, !!top);
  const free = view.freeRecommendations.slice(0, CHECK_SCOPE.freeRecommendations);
  // nur Zahlen: Titel und Texte der übrigen Maßnahmen, Ranglistenwerte und Quellen verlassen den Server nicht
  const preview = lockedPreview(s, free.map((r) => r.area), REPORT_SCOPE);
  const brandName = s.brand.name || view.domain;
  const ownDomain = cleanDomain(s.brand.domain);
  const logoDomains = ownDomain ? await domainsWithLogo([ownDomain]) : new Set<string>();
  const logo = ownDomain && logoDomains.has(ownDomain) ? `/check/${view.token}/logo/${encodeURIComponent(ownDomain)}` : null;
  const chatgptPrompts = Math.min(s.prompts, CHECK_SCOPE.engineMaxPrompts.chatgpt ?? s.prompts);
  // Methodentext nennt nur KI-Suchen, die in diesem Check geantwortet haben (ältere Checks, Ausfall einer KI)
  const answered = (s.engines ?? []).filter((e) => e.responses > 0).map((e) => e.engine);
  const askedAll = answered.filter((e) => e !== 'chatgpt').map((e) => engineName(e, locale));
  const fromPrice = formatEuro(priceInfo('compact', 'initial').netCents, locale);
  // ein Signal: im Band 30–59 Akzentblau statt Grün (Grün erst ab 60)
  const ringColor = copy.accentRing ? 'var(--accent)' : verdict ? toneColor(verdict.tone) : undefined;
  const verifyMsg = verifyError === 'code_expired' ? t.check.verify.expired : verifyError ? t.check.verify.invalid : null;
  // Funnel: Ergebnis gesehen (einmal je Check, mit Score-Band)
  await markResultViewed(view.token, band).catch(() => {});

  return (
    <div className="space-y-10" data-testid="check-ready" data-band={band}>
      {canceled && <p role="status" className="rounded-xl bg-subtle px-4 py-3 text-sm">{t.buy.canceled}</p>}
      {verified && <p role="status" className="rounded-xl bg-accent-soft px-4 py-3 text-sm">{t.check.verify.okReady}</p>}
      {verifyMsg && <p role="alert" className="rounded-xl bg-subtle px-4 py-3 text-sm" data-testid="check-verify-error">{verifyMsg}</p>}
      {/* Kopf: Urteil in einem Satz, Zahl mit Spanne, dann konkrete Fälle */}
      <section aria-labelledby="teaser-title" className="rounded-3xl bg-card p-6 shadow-card sm:p-8">
        <div id="teaser-head">
          <div className="flex items-start gap-3">
            <BrandMark name={brandName} src={logo} size={32} own />
            <div className="min-w-0">
              <h1 id="teaser-title" className="text-[1.375rem] font-semibold leading-tight tracking-tight [overflow-wrap:anywhere] sm:text-[1.75rem]">{c.headline[copy.headline](brandName)}</h1>
              <p className="mt-1 text-[13px] text-muted">{view.domain} · {c.sampleFrom(f.date(view.readyAt ?? view.createdAt, false))}</p>
            </div>
          </div>
          {est.simulated && (
            <p role="note" className="mt-4 rounded-xl bg-subtle px-4 py-3 text-sm" data-testid="teaser-simulated">{c.simulatedNote}</p>
          )}
          {/* schmal: Kennzahl-Zeile über die ganze Breite, darunter kleiner Ring links neben der großen Zeile, dann die Sätze;
              ab sm steht der Ring links und alles andere rechts daneben */}
          <div className="mt-5 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-2.5 sm:mt-6 sm:gap-x-10 sm:gap-y-1.5">
            <p className={`col-span-2 text-sm text-muted ${est.score === null ? '' : 'sm:col-span-1 sm:col-start-2 sm:row-start-1 sm:self-end'}`}>
              {c.score}{est.score !== null && <> · {c.approx} {est.score} </>}
              {/* „von 100“ und das „?“ brechen nie auseinander */}
              <span className="whitespace-nowrap">{est.score !== null ? c.of100 : ''}<Hint>{c.scoreHint}</Hint></span>
            </p>
            {est.score !== null && verdict && (
              <div className="flex flex-col items-center gap-1.5 sm:col-start-1 sm:row-span-3 sm:row-start-1 sm:gap-2">
                <ScoreRing score={est.score} tone={verdict.tone} color={ringColor} className="size-[88px] sm:size-[148px]" />
                {est.simulated && <span className="rounded-full bg-subtle px-2.5 py-0.5 text-[13px] font-medium text-muted">{c.simulated}</span>}
              </div>
            )}
            {verdict && (
              <p className="flex min-w-0 items-baseline gap-2.5 text-[1.375rem] font-semibold leading-tight tracking-tight sm:col-start-2 sm:row-start-2 sm:text-[1.75rem]" data-testid="teaser-big-line" data-kind={copy.bigLine}>
                <span aria-hidden className="inline-block size-3 shrink-0 rounded-full" style={{ background: ringColor }} />
                <span>{copy.bigLine === 'gap' ? c.gapLine(gaps, counts.responses) : verdict.label}</span>
              </p>
            )}
            {/* höchstens drei Zeilen: genannt in X von Y · meistgenannter Wettbewerber · Stichprobe mit Spanne */}
            <div className={`col-span-2 min-w-0 ${est.score === null ? '' : 'sm:col-span-1 sm:col-start-2 sm:row-start-3 sm:self-start'}`}>
              <p className="text-[17px]" data-testid="teaser-named">
                {band === 'none' ? c.tooFew : band === 'zero' ? c.subZero(counts.responses, brandName) : (
                  <>
                    {c.subNamed(counts.mentioned, counts.responses)}
                    {copy.gapSentence && <> {c.subGaps(gaps)}</>}
                    {band === 'high' && <> {c.subHigh(s.prompts, REPORT_SCOPE.compact.prompts)}</>}
                  </>
                )}
              </p>
              {top && <p className="mt-1 text-[15px]" data-testid="teaser-top-competitor">{c.topCompetitor(top.name, top.promptsMentioned, s.prompts)}</p>}
              {est.range && <p className="mt-1.5 text-[13px] text-muted" data-testid="teaser-range">{(est.simulated ? c.rangeSimulated : c.range)(est.range.low, est.range.high)}</p>}
            </div>
          </div>
        </div>
        {view.findings && <Findings findings={view.findings} max={2} showCount={!copy.gapInHead} />}
      </section>

      <WhyItMatters full={copy.fullWhy} />

      {/* Maßnahmen: Zahl, genau eine vollständig – die übrigen stehen nur als Zahl in der Berichtsvorschau */}
      <section aria-labelledby="t-recs">
        <h2 id="t-recs" className="text-[1.375rem] font-semibold tracking-tight" data-testid="teaser-recs-total">
          {s.recommendationsTotal > 0 ? c.recsFound(s.recommendationsTotal) : c.recsNone}
        </h2>
        {free.length > 0 && (
          <>
            <h3 className="mb-3 mt-4 text-sm font-medium text-muted">{c.free}</h3>
            <div>{free.map((r) => <TeaserRecCard key={r.id} rec={r} />)}</div>
          </>
        )}
      </section>

      <LockedPreview preview={preview} topCompetitor={top?.name ?? null} token={view.token} fromPrice={fromPrice} />

      <BuyOptions checkToken={view.token} recommended={copy.recommended} caveat={c.caveat(REPORT_SCOPE.compact.repetitions)} />

      {/* Rückholung hinter den Kaufoptionen (unterbricht den Kaufpfad nicht): Link schicken lassen (Double-Opt-in) oder kopieren.
          Nur solange der Check eine Adresse annimmt (einige Tage nach dem Fertigwerden, ohne bestätigte Adresse). */}
      {view.emailOpen && (
        <section aria-labelledby="save-title" className="rounded-2xl bg-card p-5 shadow-card sm:p-6" data-testid="check-save">
          <h2 id="save-title" className="text-[17px] font-semibold tracking-tight">{t.check.save.title}</h2>
          <p className="mb-3 mt-0.5 text-[15px] text-muted">{t.check.save.text}</p>
          <CheckNotifyForm token={view.token} siteKey={view.turnstileSiteKey} sentTo={verifyMsg ? null : view.emailMasked} confirmed={false} consent={view.marketingConsent}
            submitLabel={t.check.save.submit} ready
            extra={<CopyButton text={`${publicUrl()}/check/${view.token}`} label={t.check.save.copy} className="btn justify-center" testId="check-copy-link" />} />
        </section>
      )}

      {view.questions && (
        <details id="fragen" className="group rounded-2xl bg-card shadow-card" data-testid="check-questions">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-2xl p-5 text-[15px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-accent sm:px-6 [&::-webkit-details-marker]:hidden" data-testid="check-questions-toggle">
            <span>{t.check.details.summary(view.questions.list.length)}</span>
            <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-muted transition-transform group-open:rotate-180 motion-reduce:transition-none"><path d="M6 9l6 6 6-6" /></svg>
          </summary>
          <div className="border-t border-border/70 p-5 sm:p-6">
            <h3 className="text-[17px] font-semibold tracking-tight">{t.check.questions.title(view.questions.list.length)}</h3>
            <p className="mt-1 text-[15px] text-muted">{view.editable ? t.check.questions.text : t.check.questions.locked}</p>
            {view.questions.edited && <p className="mt-1 text-[13px] text-muted">{t.check.questions.edited}</p>}
            <div className="mt-4">
              <CheckListEditor token={view.token} kind="questions" items={view.questions.list} max={view.questions.max} editable={view.editable} collapsed={5} testId="question-editor" />
            </div>
            <p className="mt-3 text-[13px] text-muted">{t.check.questions.strategyNote(Math.max(0, REPORT_SCOPE.strategy.prompts - view.questions.list.length))}</p>
            {/* nur der Strategiebericht arbeitet mit Themen (die Standortbestimmung misst die 20 Fragen ohne Gruppierung) */}
            <div className="mt-6 border-t border-border/70 pt-5" data-testid="check-topics">
              <h3 className="text-[17px] font-semibold tracking-tight">{t.check.details.topicsTitle}</h3>
              <p className="mb-3 mt-1 text-[15px] text-muted">{t.check.topics.text}</p>
              <CheckListEditor token={view.token} kind="topics" items={view.topics} max={TOPICS.max} editable={view.editable} testId="topic-editor" />
            </div>
          </div>
        </details>
      )}

      {/* Methode: für das Vertrauen nötig, für die Entscheidung nicht – eingeklappt, per Tastatur bedienbar (<details>) */}
      <details className="group rounded-2xl bg-subtle/60 text-sm" data-testid="check-method">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-2xl p-5 text-[15px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-accent sm:px-6 [&::-webkit-details-marker]:hidden" data-testid="check-method-toggle">
          <span>{c.method}</span>
          <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-muted transition-transform group-open:rotate-180 motion-reduce:transition-none"><path d="M6 9l6 6 6-6" /></svg>
        </summary>
        {/* der Hinweis, dass der Berichtswert abweichen kann, steht offen unter den Kaufkarten (BuyOptions `caveat`) */}
        <p className="px-5 pb-5 text-muted sm:px-6" data-testid="teaser-method">
          {c.methodText(s.prompts, f.list(askedAll), answered.includes('chatgpt') ? chatgptPrompts : null, s.responses)}
        </p>
      </details>

      <StickyBuyBar token={view.token} headId="teaser-head" buyId="kaufen" label={t.check.bar.label}
        text={s.recommendationsTotal > 0 ? t.check.bar.text(s.recommendationsTotal, brandName) : t.check.bar.textNone(brandName)}
        textShort={s.recommendationsTotal > 0 ? t.check.bar.textShort(s.recommendationsTotal) : t.check.bar.textNoneShort} cta={t.check.bar.cta(fromPrice)} />
    </div>
  );
}
