// Funnel-Ereignisse für die Beta-Kennzahlen. Wirft nie; keine personenbezogenen Daten in props.
import { db, funnelEvent } from '@askmetry/db';
import { and, eq, gte, isNull, sql } from 'drizzle-orm';

export type FunnelEventName =
  | 'check_started' | 'check_email_submitted' | 'check_verified' | 'check_ready' | 'checkout_started' | 'report_paid'
  | 'report_started' | 'report_autostarted' | 'report_autostart_failed' | 'report_ready' | 'report_emailed' | 'remeasure_reminded' | 'remeasure_paid' | 'recommendation_done'
  // Check-Seite vor dem Kauf: erster sichtbarer Zwischenstand (props.ms = Zeit seit Start), Einwilligung in Erinnerung/Tipps,
  // Fragen/Themen bearbeitet, Kaufformular geöffnet („Kasse geöffnet“; checkout_started = weiter zur Zahlung), Erinnerungsmail
  | 'check_progress_seen' | 'check_consent_given' | 'check_questions_edited' | 'check_topics_edited' | 'checkout_opened' | 'check_reminded'
  // Ergebnisseite und Kaufstrecke: Ergebnis gesehen (einmal je Check; props.band = Score-Band), Adresse auf der fertigen
  // Ergebnisseite hinterlassen, Klick Richtung Kauf (einmal je Check und props.source = bar | preview | card, props.tier bei den
  // Karten), Registrierung aus der Kaufstrecke geöffnet (einmal je Check) / Konto angelegt (einmal je Konto, mit user_id),
  // Beispielbericht geöffnet (props.source = preview | card | home). „Bezahlt“ ist report_paid, „weiter zur Zahlung“ checkout_started.
  | 'result_viewed' | 'result_email_submitted' | 'buy_click' | 'signup_started' | 'signup_done' | 'sample_report_opened';

type Fields = { checkId?: string; reportId?: string; workspaceId?: string; userId?: string; props?: Record<string, unknown> };

const PII_KEYS = /mail|name|phone|ip|address|token|code/i;

const cleanProps = (p: Record<string, unknown> | undefined) => {
  const props = p ? Object.fromEntries(Object.entries(p).filter(([k, v]) => !PII_KEYS.test(k) && v !== undefined)) : null;
  return props && Object.keys(props).length ? props : null;
};
/** Schlüssel, die der PII-Filter nicht speichern würde (für trackEventOnce: solche Schlüssel taugen nicht zum Wiederfinden). */
export const strippedMatchKeys = (match: Record<string, string>) => Object.keys(match).filter((k) => PII_KEYS.test(k));
const row = (name: FunnelEventName, fields: Fields) => ({
  name, checkId: fields.checkId ?? null, reportId: fields.reportId ?? null, workspaceId: fields.workspaceId ?? null,
  userId: fields.userId ?? null, props: cleanProps(fields.props),
});

export async function trackEvent(name: FunnelEventName, fields: Fields = {}): Promise<void> {
  try {
    await db.insert(funnelEvent).values(row(name, fields));
  } catch (e) {
    console.error(`[hosted] Funnel-Ereignis ${name} nicht gespeichert: ${(e as Error)?.message ?? e}`);
  }
}

/**
 * Ereignis höchstens einmal speichern: je Check (mit `checkId`) bzw. ohne Check je `match` innerhalb von `withinMs`.
 * `match` = props, die zusätzlich übereinstimmen müssen (z. B. { source: 'bar' }) – sie werden mitgespeichert.
 * Prüfen und Einfügen laufen unter einer Advisory-Sperre, damit auch gleichzeitige Aufrufe (Schleife, Doppelklick,
 * zwei Tabs) nur eine Zeile ergeben. Liefert true, wenn gespeichert wurde. Wirft nie.
 */
export async function trackEventOnce(name: FunnelEventName, fields: Fields, opts: { match?: Record<string, string>; withinMs?: number } = {}): Promise<boolean> {
  const match = opts.match ?? {};
  // Ein Schlüssel, den der PII-Filter aus props entfernt, würde nie gespeichert – die Einmal-Prüfung fände ihn nie wieder
  // und jedes Ereignis würde erneut geschrieben. Das ist ein Programmierfehler: in Entwicklung und Tests laut scheitern.
  const stripped = strippedMatchKeys(match);
  if (stripped.length) {
    const msg = `trackEventOnce(${name}): Schlüssel ${stripped.join(', ')} würde vom PII-Filter entfernt – anderen Namen wählen`;
    if (process.env.NODE_ENV !== 'production') throw new Error(msg);
    console.error(`[hosted] ${msg}`);
    return false;
  }
  try {
    return await db.transaction(async (tx) => {
      const key = `askmetry:funnel:${name}:${fields.checkId ?? '-'}:${JSON.stringify(Object.entries(match).sort())}`;
      await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${key}, 0))`);
      const seen = await tx.$count(funnelEvent, and(
        eq(funnelEvent.name, name),
        fields.checkId ? eq(funnelEvent.checkId, fields.checkId) : isNull(funnelEvent.checkId),
        ...(opts.withinMs ? [gte(funnelEvent.createdAt, new Date(Date.now() - opts.withinMs))] : []),
        ...Object.entries(match).map(([k, v]) => sql`${funnelEvent.props}->>${k} = ${v}`),
      ));
      if (seen) return false;
      await tx.insert(funnelEvent).values(row(name, { ...fields, props: { ...fields.props, ...match } }));
      return true;
    });
  } catch (e) {
    console.error(`[hosted] Funnel-Ereignis ${name} nicht gespeichert: ${(e as Error)?.message ?? e}`);
    return false;
  }
}
