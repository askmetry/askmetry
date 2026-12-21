import Link from 'next/link';
import { REPORT_SCOPE, type ReportTier } from '@askmetry/core/hosted/config';
import { priceInfo } from '@/lib/billing/price';
import { formatEuro } from '@/components/marketing/format';
import { getI18n } from '@/lib/i18n/server';
import { SampleReportLink } from './sample-report';

/**
 * Beide Berichte mit Preis (netto, durchgestrichener Listenpreis) und drei beschrifteten Zeilen in gleicher Reihenfolge
 * (30-Tage-Plan · Fragen · Wettbewerber; Zahlen aus REPORT_SCOPE) – so sieht man den Unterschied, ohne zwei Listen
 * abzugleichen. Was beide enthalten, steht einmal darunter. Der empfohlene Bericht steht zuerst und ist
 * hervorgehoben (Hauptbutton): in der Regel der Strategiebericht, ab Score 60 die Standortbestimmung („Empfohlen für
 * deinen Stand“, siehe headCopy). Button → Kaufformular; `von=karte` zählt dort den Klick (Funnel buy_click).
 * Fragen und Themen bearbeitet man im eingeklappten Abschnitt unter den Kaufoptionen.
 */
export async function BuyOptions({ checkToken, recommended = 'strategy', caveat }: { checkToken: string; recommended?: ReportTier; /** eine Zeile: der Berichtswert kann vom Check abweichen */ caveat?: string }) {
  const { t, locale } = await getI18n();
  const b = t.check.buy;
  const fx = b.facts;
  const all: Record<ReportTier, { name: string; tagline: string; facts: { label: string; value: string; strong?: boolean; off?: boolean }[] }> = {
    strategy: {
      name: b.strategy, tagline: b.strategyTagline,
      facts: [
        { label: fx.plan, value: fx.planYes, strong: true },
        { label: fx.questions, value: fx.questionsTopics(REPORT_SCOPE.strategy.prompts) },
        { label: fx.competitors, value: fx.upTo(REPORT_SCOPE.strategy.competitors) },
      ],
    },
    compact: {
      name: b.compact, tagline: b.compactTagline,
      facts: [
        { label: fx.plan, value: fx.planNo, off: true },
        { label: fx.questions, value: fx.questionsPlain(REPORT_SCOPE.compact.prompts) },
        { label: fx.competitors, value: fx.upTo(REPORT_SCOPE.compact.competitors) },
      ],
    },
  };
  const order: ReportTier[] = recommended === 'compact' ? ['compact', 'strategy'] : ['strategy', 'compact'];
  return (
    <section id="kaufen" aria-labelledby="kaufen-title" className="scroll-mt-20">
      <h2 id="kaufen-title" className="text-[1.375rem] font-semibold tracking-tight">{b.title}</h2>
      <p className="mt-1 max-w-2xl text-[15px] text-muted">{b.intro}</p>
      <div className="mt-5 grid items-start gap-4 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        {order.map((tier) => {
          const { name, tagline, facts } = all[tier];
          const main = tier === recommended;
          const p = priceInfo(tier, 'initial');
          return (
            <article key={tier} data-tier={tier} data-recommended={main || undefined}
              className={`flex flex-col rounded-2xl bg-card shadow-card ${main ? 'p-6 ring-2 ring-accent sm:p-7' : 'p-6 md:mt-4'}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className={`font-semibold tracking-tight ${main ? 'text-[1.25rem]' : 'text-[17px]'}`}>{name}</h3>
                {main && <span className="rounded-full bg-accent px-2.5 py-0.5 text-xs font-semibold text-accent-fg">{tier === 'compact' ? b.recommendedForYou : b.recommended}</span>}
              </div>
              <p className="mt-1 text-[15px] text-muted">{tagline}</p>
              <p className="mt-4 flex flex-wrap items-baseline gap-x-2">
                <span className={`font-semibold tabular-nums tracking-tight ${main ? 'text-[2.25rem] leading-none' : 'text-3xl'}`}>{formatEuro(p.netCents, locale)}</span>
                {p.listCents && <span className="text-sm text-muted"><span className="sr-only">{b.listPrice} </span><s>{formatEuro(p.listCents, locale)}</s></span>}
                {p.listCents && <span className="text-xs font-medium text-good">{b.betaPrice}</span>}
              </p>
              <p className="mt-1 text-[13px] text-muted">{b.net}</p>
              <dl className="mt-4 flex-1 divide-y divide-border/70 border-y border-border/70 text-[15px]" data-testid="buy-facts">
                {facts.map((x) => (
                  <div key={x.label} className="flex items-baseline justify-between gap-4 py-2">
                    <dt className="text-muted">{x.label}</dt>
                    <dd className={`text-right ${x.strong ? 'font-semibold' : x.off ? 'text-muted' : 'font-medium'}`}>{x.value}</dd>
                  </div>
                ))}
              </dl>
              {/* prefetch aus: /kaufen zählt Funnel-Ereignisse und leitet Unangemeldete zur Registrierung weiter */}
              <Link href={`/kaufen?tier=${tier}&check=${encodeURIComponent(checkToken)}&von=karte`} prefetch={false} className={`btn mt-6 justify-center ${main ? 'btn-primary' : ''}`} data-testid={`buy-${tier}`}>
                {b.cta(name)}
              </Link>
              <p className="mt-2 text-center text-[13px] text-muted" data-testid="buy-reassurance">{b.reassurance}</p>
              <p className="mt-1.5 text-center text-[13px]"><SampleReportLink source="card" checkToken={checkToken} /></p>
            </article>
          );
        })}
      </div>
      <div className="mt-4 rounded-2xl bg-subtle/60 px-5 py-4" data-testid="buy-both">
        <h3 className="text-sm font-medium text-muted">{b.bothTitle}</h3>
        <ul className="mt-2 grid gap-x-6 gap-y-1.5 text-[15px] sm:grid-cols-2">
          {b.bothPoints.map((x) => <li key={x} className="flex gap-2"><span aria-hidden className="text-good">✓</span><span>{x}</span></li>)}
        </ul>
      </div>
      {caveat && <p className="mt-3 text-[13px] text-muted" data-testid="buy-caveat">{caveat}</p>}
      <p className="mt-1.5 text-[13px] text-muted">{b.remeasureNote}</p>
    </section>
  );
}
