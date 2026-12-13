import { engineName } from '@askmetry/core/present';
import type { CheckFindings } from '@askmetry/core/hosted/types';
import { getI18n } from '@/lib/i18n/server';

/**
 * Im Ergebnis: bis zu `max` konkrete Fälle mit echtem Antwort-Ausschnitt. Jede Karte ist gegliedert statt ausformuliert:
 * die Frage als Zitat, darunter „<KI-Suche> nennt“ mit den Marken als Chips und einem leeren Kreis „dich nicht“
 * (wie in der Warteansicht; „nicht genannt“ ist nie rot), dann der Ausschnitt in voller Länge (ungekürzt, damit die
 * genannte Marke auch auf schmalen Bildschirmen zu lesen ist). Zwischen den Chips steht für Screenreader ein Komma.
 * Ohne Lücken: Antworten, die dich nennen; ohne beides ein ehrlicher Hinweis. Simulierte Messungen sind gekennzeichnet.
 * `showCount = false`, wenn der Kopf der Seite den Zähler „in X Antworten …“ schon nennt.
 * Ausschnitte sind reiner Text (im Kern von Markdown/HTML befreit) und werden von React escaped.
 */
export async function Findings({ findings, max = 3, showCount = true }: { findings: CheckFindings; max?: number; showCount?: boolean }) {
  const { t, locale } = await getI18n();
  const c = t.check.findings;
  const gaps = findings.gaps.length > 0;
  const cases = (gaps ? findings.gaps : findings.wins).slice(0, Math.max(0, max));
  const title = gaps ? c.title : cases.length ? c.winsTitle : c.noneTitle;
  return (
    <section aria-labelledby="findings-title" className="mt-6 border-t border-border/70 pt-6" data-testid="check-findings" data-kind={gaps ? 'gaps' : cases.length ? 'wins' : 'none'}>
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="findings-title" className="text-[17px] font-semibold tracking-tight">{title}</h2>
        {findings.simulated && <span className="rounded-full bg-subtle px-2.5 py-0.5 text-[13px] font-medium text-muted">{c.simulated}</span>}
      </div>
      {gaps && showCount && <p className="mt-0.5 text-sm text-muted">{c.gapCount(findings.gapAnswers, findings.answers)}</p>}
      {!gaps && <p className="mt-0.5 text-sm text-muted">{cases.length ? c.winsText : c.noneText}</p>}
      {cases.length > 0 && (
        <ul className="mt-3 space-y-3">
          {cases.map((x, i) => (
            <li key={`${x.engine}-${i}`} className="rounded-2xl bg-subtle/60 p-4" data-testid="finding-case">
              <p className="text-[15px] font-medium leading-snug [overflow-wrap:anywhere]">{c.question(x.question)}</p>
              <p className="mt-2 flex flex-wrap items-center gap-1.5 text-sm" data-testid="finding-names">
                <span className="text-muted">{c.names(engineName(x.engine, locale))}</span>
                {gaps && x.competitors.map((n) => <span key={n} className="rounded-full bg-card px-2 py-0.5">{n}<span className="sr-only">,</span></span>)}
                {gaps ? (
                  <span className="inline-flex items-center gap-1.5 text-muted">
                    <span aria-hidden className="inline-block size-3 rounded-full border-2 border-faint" />{c.notYou}
                  </span>
                ) : <span className="rounded-full bg-own-soft px-2 py-0.5 font-semibold text-own">{c.you}</span>}
              </p>
              {x.excerpt && (
                <figure className="mt-2">
                  <figcaption className="sr-only">{c.excerpt}</figcaption>
                  <blockquote className="border-l-2 border-border pl-3 text-sm text-muted [overflow-wrap:anywhere]">{x.excerpt}</blockquote>
                </figure>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
