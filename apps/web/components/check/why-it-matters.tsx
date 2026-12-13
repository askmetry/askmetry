import { getI18n } from '@/lib/i18n/server';
import { MARKET_ONE_LINER, MARKET_SOURCE, MARKET_STATS, statLabel } from '@/lib/hosted/market-stats';

/** Quellenzeile, verlinkt auf die Presseinformation (neuer Tab, ohne Referrer – die Check-URL ist ein Zugangstoken). */
export async function MarketSource({ className = '' }: { className?: string }) {
  const { t, locale } = await getI18n();
  return (
    <p className={`text-[13px] text-muted ${className}`} data-testid="market-source">
      <a href={MARKET_SOURCE.url} target="_blank" rel="noopener noreferrer" className="underline decoration-border underline-offset-2 hover:text-fg">
        {MARKET_SOURCE.line[locale]}<span className="sr-only"> {t.check.why.sourceNewTab}</span>
      </a>
    </p>
  );
}

/**
 * „Warum das zählt“: zwei Zahlen aus der Bitkom-Befragung mit einfacher Grafik (10 Kreise, Balken) und Quelle.
 * `full = false` (Score ab 60): eine Zeile ohne Grafik. Zahlen und Sätze kommen nur aus market-stats.ts.
 */
export async function WhyItMatters({ full }: { full: boolean }) {
  const { t, locale } = await getI18n();
  const w = t.check.why;
  const { aiChat, aiSummary } = MARKET_STATS;
  if (!full) {
    return (
      <p className="text-[15px] text-muted" data-testid="check-why" data-variant="short">
        {MARKET_ONE_LINER[locale]} (<a href={MARKET_SOURCE.url} target="_blank" rel="noopener noreferrer" className="underline decoration-border underline-offset-2 hover:text-fg">
          {MARKET_SOURCE.short[locale]}<span className="sr-only"> {w.sourceNewTab}</span>
        </a>).
      </p>
    );
  }
  const filled = Math.round(aiChat.value / 10);
  return (
    <section aria-labelledby="t-why" data-testid="check-why" data-variant="full">
      <h2 id="t-why" className="text-[1.375rem] font-semibold tracking-tight">{w.title}</h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl bg-card p-5 shadow-card sm:p-6">
          <p className="text-[2.5rem] font-semibold leading-none tracking-tight tabular-nums">{statLabel(aiChat, locale)}</p>
          <div aria-hidden className="mt-4 flex gap-1.5">
            {Array.from({ length: 10 }, (_, i) => (
              <span key={i} className={`size-4 rounded-full sm:size-5 ${i < filled ? 'bg-accent' : 'border-2 border-border'}`} />
            ))}
          </div>
          <p className="mt-4 text-[15px]">{aiChat.sentence[locale]}</p>
        </div>
        <div className="rounded-2xl bg-card p-5 shadow-card sm:p-6">
          <p className="text-[2.5rem] font-semibold leading-none tracking-tight tabular-nums">{statLabel(aiSummary, locale)}</p>
          <div aria-hidden className="mt-4 flex h-4 items-center sm:h-5">
            <div className="h-3 w-full overflow-hidden rounded-full bg-subtle">
              <div className="h-full rounded-full bg-accent" style={{ width: `${aiSummary.value}%` }} />
            </div>
          </div>
          <p className="mt-4 text-[15px]">{aiSummary.sentence[locale]}</p>
        </div>
      </div>
      <MarketSource className="mt-3" />
      <p className="mt-3 text-[17px] font-medium">{w.closing}</p>
    </section>
  );
}
