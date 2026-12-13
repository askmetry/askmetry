import { getI18n } from '@/lib/i18n/server';

/** Statische Dateien des Beispielberichts (erfundene Marke Nordwerk), erzeugt mit `pnpm --filter @askmetry/report sample`. */
export const SAMPLE_PAGES = [
  { key: 'overview', src: '/beispiel/seite-uebersicht.jpg' },
  { key: 'comparison', src: '/beispiel/seite-vergleich.jpg' },
  { key: 'action', src: '/beispiel/seite-massnahme.jpg' },
] as const;
/** Seitenbilder: 600 px breit, der bedruckte obere Teil der A4-Seite (55 %) */
export const SAMPLE_PAGE_SIZE = { width: 600, height: 467 };

/**
 * Link „Beispielbericht ansehen (PDF)“ – neuer Tab. Er führt über /beispielbericht, das den Klick serverseitig zählt
 * (Funnel sample_report_opened, ohne Skript) und zum statischen PDF weiterleitet. `noreferrer`: die Check-URL ist ein Zugangstoken.
 */
export async function SampleReportLink({ source, checkToken, className = '' }: { source: 'preview' | 'card' | 'home'; checkToken?: string; className?: string }) {
  const p = (await getI18n()).t.check.preview;
  const q = new URLSearchParams({ von: source, ...(checkToken ? { check: checkToken } : {}) });
  return (
    <a href={`/beispielbericht?${q}`} target="_blank" rel="noopener noreferrer nofollow" data-testid={`sample-link-${source}`}
      className={`text-accent underline decoration-accent/40 underline-offset-2 hover:decoration-accent ${className}`}>
      {p.sampleLink}<span className="sr-only"> {p.sampleNewTab}</span>
    </a>
  );
}

/** „So sieht der Bericht aus“: drei Seiten des Beispielberichts nebeneinander (schmal: waagerecht wischbar), gekennzeichnet als Beispiel. */
export async function SampleReportPages({ checkToken }: { checkToken: string }) {
  const p = (await getI18n()).t.check.preview;
  return (
    <div className="mt-5 border-t border-border/70 pt-5" data-testid="sample-report">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h3 className="text-[17px] font-semibold tracking-tight">{p.sampleTitle}</h3>
        <span className="rounded-full bg-comp-soft px-2.5 py-0.5 text-[13px] font-medium text-warn">{p.sampleBadge}</span>
      </div>
      {/* schmal: eine Zeile zum Wischen – die nächste Seite schaut deutlich hervor, dazu ein kurzer Hinweis; ab sm drei Spalten.
          tabIndex: per Tastatur rollbar */}
      <p className="mt-2 text-[13px] text-muted sm:hidden" data-testid="sample-swipe-hint">{p.sampleSwipe} <span aria-hidden>→</span></p>
      <ul tabIndex={0} aria-label={p.sampleTitle}
        className="-mx-5 mt-2 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 pb-2 outline-none focus-visible:ring-2 focus-visible:ring-accent sm:mx-0 sm:grid sm:grid-cols-3 sm:gap-4 sm:overflow-visible sm:px-0 sm:pb-0">
        {SAMPLE_PAGES.map((pg) => (
          <li key={pg.key} className="w-[78%] shrink-0 snap-start sm:w-auto">
            <figure>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={pg.src} alt={p.samplePages[pg.key].alt} width={SAMPLE_PAGE_SIZE.width} height={SAMPLE_PAGE_SIZE.height} loading="lazy" decoding="async"
                className="h-auto w-full rounded-lg border border-border bg-white" />
              <figcaption className="mt-1.5 text-[13px] text-muted">{p.samplePages[pg.key].caption}</figcaption>
            </figure>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-[15px]"><SampleReportLink source="preview" checkToken={checkToken} /></p>
    </div>
  );
}
