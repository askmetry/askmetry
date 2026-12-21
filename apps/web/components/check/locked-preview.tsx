import type { ReactNode } from 'react';
import { catText } from '@/components/viz-style';
import { getI18n } from '@/lib/i18n/server';
import { AREA_CATEGORY, type LockedPreview as Preview } from '@/lib/hosted/teaser';
import { BuyAnchor } from './buy-anchor';
import { SampleReportPages } from './sample-report';

const Lock = () => (
  <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="mt-[3px] shrink-0 text-muted">
    <rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" />
  </svg>
);

/**
 * Gesperrte Berichtsvorschau: fünf Zeilen mit Schloss, die sagen, was der Bericht enthält – mit Zahlen aus dem Check
 * (Anzahl Maßnahmen je Bereich) und aus dem Berichtsumfang (Antworten je Bericht, jeweils „bis zu“; die Zahl der Wettbewerber steht an den Kaufkarten),
 * darunter drei Seiten des Beispielberichts (erfundene Marke). Gesperrte Inhalte selbst (Titel und Texte
 * der Maßnahmen, Ranglistenwerte, Quellen) kommen hier nie an: Die Komponente bekommt nur `LockedPreview` und den Namen
 * des meistgenannten Wettbewerbers, der in den Befunden ohnehin steht. Die Mini-Rangliste ist ein festes Schema.
 */
export async function LockedPreview({ preview, topCompetitor, token, fromPrice }: { preview: Preview; topCompetitor: string | null; token: string; fromPrice: string }) {
  const { t, locale } = await getI18n();
  const p = t.check.preview;
  const areas = preview.more?.areas.map((a) => `${a.n} ${catText(AREA_CATEGORY[a.area], locale).label}`).join(' · ');
  const rows: { key: string; strong: string; rest: string; extra?: ReactNode }[] = [
    ...(preview.more ? [{ key: 'more', strong: p.more(preview.more.total), rest: areas || p.moreRest }] : []),
    { key: 'competitors', strong: p.competitors, rest: p.competitorsRest, extra: <RankingSchema top={topCompetitor} you={p.schemaYou} label={p.schemaLabel} caption={p.schemaCaption} /> },
    { key: 'sources', strong: p.sources, rest: p.sourcesRest },
    { key: 'answers', strong: p.answers, rest: p.answersRest(preview.answers.compact, preview.answers.strategy) },
    { key: 'plan', strong: p.plan, rest: p.planRest },
  ];
  return (
    <section aria-labelledby="t-preview" className="rounded-2xl bg-card p-5 shadow-card sm:p-6" data-testid="teaser-locked">
      <h2 id="t-preview" className="text-[1.375rem] font-semibold tracking-tight">{p.title}</h2>
      <ul className="mt-3 divide-y divide-border/70">
        {rows.map((r) => (
          <li key={r.key} className="py-3.5" data-preview-row={r.key}>
            <div className="flex gap-3">
              <Lock />
              {/* Titel und Zusatz getrennt: die fetten Zeilen lassen sich allein überfliegen */}
              <p className="min-w-0 text-[15px] [overflow-wrap:anywhere]">
                <span className="sr-only">{p.locked}: </span>
                <strong className="font-semibold">{r.strong}</strong>
                <span className="sr-only"> – </span>
                <span className="block text-sm text-muted sm:ml-2 sm:inline">{r.rest}</span>
              </p>
            </div>
            {r.extra}
          </li>
        ))}
      </ul>
      <SampleReportPages checkToken={token} />
      <BuyAnchor token={token} source="preview" className="btn btn-primary mt-4 w-full justify-center !py-2.5 sm:w-auto" testId="preview-cta">{p.cta(fromPrice)}</BuyAnchor>
    </section>
  );
}

/** Feste, gleichmäßig abgestufte Balken – keine Messwerte. Nur der erste Balken trägt einen Namen (meistgenannter Wettbewerber). */
const SCHEMA_WIDTHS = [88, 68, 48, 28];
const SCHEMA_YOU_ROW = 2;

function RankingSchema({ top, you, label, caption }: { top: string | null; you: string; label: string; caption: string }) {
  return (
    <figure className="ml-7 mt-3 max-w-md rounded-xl bg-subtle/60 p-4" aria-label={label} data-testid="preview-schema">
      <div aria-hidden className="space-y-2">
        {SCHEMA_WIDTHS.map((w, i) => {
          const name = i === 0 ? top : i === SCHEMA_YOU_ROW ? you : null;
          const own = i === SCHEMA_YOU_ROW;
          return (
            <div key={i} className="flex items-center gap-3">
              <span className="w-28 shrink-0 truncate text-[13px] sm:w-36">
                {name ? <span className={own ? 'font-semibold text-own' : 'font-medium'}>{name}</span> : <span className="inline-block h-2.5 w-16 rounded-full bg-border align-middle" />}
              </span>
              <span className="h-2.5 flex-1 overflow-hidden rounded-full">
                <span className={`block h-full rounded-full ${own ? 'bg-own' : name ? 'bg-faint' : 'bg-border'}`} style={{ width: `${w}%` }} />
              </span>
            </div>
          );
        })}
      </div>
      <figcaption className="mt-3 text-[13px] text-muted">{caption}</figcaption>
    </figure>
  );
}
