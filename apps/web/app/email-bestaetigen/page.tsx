import { notFound, redirect } from 'next/navigation';
import { VerifiedNotice, VerifyNotice } from '@/components/auth/auth-form';
import { getSession } from '@/lib/session';
import { getT } from '@/lib/i18n/server';
import { checkBrief } from '@/lib/hosted/data';
import { isHosted } from '@/lib/hosted/server';
import { purchaseFromNext, safeNext } from '@/lib/hosted/safe-next';

export async function generateMetadata() {
  return { title: (await getT()).account.verify.metaTitle, robots: { index: false } };
}

/**
 * Ziel des Bestätigungslinks (callbackURL). Der Link meldet niemanden an (er kann bei einer vertippten Adresse bei einer
 * fremden Person landen): Wer in diesem Browser angemeldet ist, geht nach der Bestätigung weiter zu `next`; ohne Sitzung
 * steht hier nur „bestätigt – bitte anmelden“.
 * Die Bestätigung ist kein Pflichtschritt mehr: Wer den Link erst nach dem Kauf öffnet, landet bei seinen Berichten
 * statt noch einmal auf dem Kaufformular desselben Checks.
 * Bei Fehlern (abgelaufen/ungültig) hängt better-auth `?error=…` an → Hinweis + „Mail erneut senden“.
 */
export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!isHosted()) notFound();
  const sp = await searchParams;
  let next = safeNext(typeof sp.next === 'string' ? sp.next : null);
  const s = await getSession();
  const token = purchaseFromNext(next)?.checkToken;
  if (token && s && (await checkBrief(token))?.purchased) next = '/w';
  if (s?.user.emailVerified && !sp.error) redirect(next ?? '/w');
  if (!s && !sp.error) return <VerifiedNotice next={next} />;
  return <VerifyNotice email={s?.user.email ?? null} next={next} expired={!!sp.error} />;
}
