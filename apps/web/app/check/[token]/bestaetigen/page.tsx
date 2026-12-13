import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { PublicShell } from '@/components/public-shell';
import { confirmCheckEmail } from '@/lib/actions/check';
import { peekCheckEmailCode } from '@/lib/hosted/data';
import { isHosted } from '@/lib/hosted/server';
import { getT } from '@/lib/i18n/server';

const TOKEN_RE = /^[A-Za-z0-9_-]{16,128}$/;
type Props = { params: Promise<{ token: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata(): Promise<Metadata> {
  // Token und Code sind Zugang: nie indexieren, nie als Referrer weitergeben
  return { title: (await getT()).check.confirm.metaTitle, robots: { index: false, follow: false }, referrer: 'no-referrer' };
}

/**
 * Link aus der Bestätigungsmail des Schnell-Checks. Das bloße Öffnen bestätigt nichts – Mail-Programme und Virenscanner
 * rufen Links automatisch ab und würden sonst das Double-Opt-in (und die Werbe-Einwilligung) auslösen. Die Seite zeigt
 * einen Knopf; erst dessen POST (Server Action confirmCheckEmail) bestätigt. Gleiches Muster wie /abmelden.
 * Ungültiger oder abgelaufener Code → zurück zum Check, der den Fehler erklärt; schon bestätigt → einfach zum Check.
 */
export default async function ConfirmCheckEmailPage({ params, searchParams }: Props) {
  const { token } = await params;
  if (!isHosted() || !TOKEN_RE.test(token)) notFound();
  const raw = (await searchParams).code;
  const code = (typeof raw === 'string' ? raw : '').slice(0, 200);
  const peek = code ? await peekCheckEmailCode(token, code) : { state: 'invalid' as const };
  if (peek.state === 'verified') redirect(`/check/${token}`);
  if (peek.state !== 'valid') redirect(`/check/${token}?fehler=${peek.state === 'expired' ? 'code_expired' : 'code_invalid'}`);
  const t = (await getT()).check.confirm;
  return (
    <PublicShell width="max-w-[640px]">
      <section className="rounded-3xl bg-card p-6 text-center shadow-card sm:p-10" data-testid="check-confirm">
        <p className="text-sm text-muted">{peek.domain}</p>
        <h1 className="mt-2 text-[1.5rem] font-semibold tracking-tight">{t.title}</h1>
        <p className="mx-auto mt-2 max-w-md text-[15px] text-muted">{peek.emailMasked ? t.text(peek.emailMasked) : t.textNoEmail}</p>
        <form action={confirmCheckEmail} className="mt-6">
          <input type="hidden" name="token" value={token} />
          <input type="hidden" name="code" value={code} />
          <button type="submit" className="btn btn-primary !px-6 !py-2.5" data-testid="check-confirm-submit">{t.submit}</button>
        </form>
      </section>
    </PublicShell>
  );
}
