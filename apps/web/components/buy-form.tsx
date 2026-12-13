'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useActionState, useState } from 'react';
import { authClient } from '@/lib/auth-client';
import { buyReport } from '@/lib/billing/actions';
import type { BuyState } from '@/lib/billing/buy';
import { useT } from '@/lib/i18n/client';

/** Kaufformular: Pflicht-Häkchen B2B + AGB, dann buyReport (leitet zur Zahlung weiter oder liefert einen Fehlertext). */
export function BuyForm({ tier, kind, checkToken, workspaceSlug }: { tier: 'compact' | 'strategy'; kind: 'initial' | 'remeasure'; checkToken?: string; workspaceSlug?: string }) {
  const t = useT().buy;
  const [state, run, pending] = useActionState<BuyState, FormData>(buyReport, null);
  const err = state?.error;
  return (
    <form action={run} className="space-y-4" data-testid="buy-form" aria-describedby={err ? 'buy-error' : undefined}>
      <input type="hidden" name="tier" value={tier} />
      <input type="hidden" name="kind" value={kind} />
      {checkToken && <input type="hidden" name="checkToken" value={checkToken} />}
      {workspaceSlug && <input type="hidden" name="workspaceSlug" value={workspaceSlug} />}
      <label className="flex items-start gap-3 text-[15px]">
        <input type="checkbox" name="b2b" required className="mt-1 size-4 shrink-0" aria-invalid={state?.code === 'b2bRequired' || undefined} />
        <span>{t.b2b}</span>
      </label>
      <label className="flex items-start gap-3 text-[15px]">
        <input type="checkbox" name="terms" required className="mt-1 size-4 shrink-0" aria-invalid={state?.code === 'termsRequired' || undefined} />
        <span>
          {t.termsBefore} <Link href="/agb" target="_blank" className="text-accent hover:underline">{t.termsLink}</Link> {t.termsMiddle}{' '}
          <Link href="/datenschutz" target="_blank" className="text-accent hover:underline">{t.privacyLink}</Link>{t.termsAfter === '.' ? '.' : ` ${t.termsAfter}`}
        </span>
      </label>
      {err && <p id="buy-error" role="alert" className="rounded-md bg-subtle px-3 py-2 text-sm text-bad">{err}</p>}
      <button type="submit" className="btn btn-primary w-full justify-center !py-2.5" disabled={pending}>{pending ? t.busy : t.submit}</button>
      <p className="text-center text-[13px] text-muted">{t.reassurance}</p>
      <p className="text-[13px] text-muted">{t.reminderNote}</p>
    </form>
  );
}

/**
 * „Andere Adresse verwenden“ unter der Lieferadresse (nur beim Kauf aus einem Check): Ein Konto hat genau eine Adresse –
 * mit einer anderen bestellt man über ein anderes Konto. Also abmelden und zurück zur Registrierung der Kaufstrecke
 * (dort führt „Anmelden“ auch zu einem bestehenden Konto). Klappt das Abmelden nicht, bleibt man hier und sieht warum.
 */
export function ChangeEmailButton({ next, label, failed }: { next: string; label: string; failed: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  async function change() {
    setBusy(true);
    setError(false);
    let ok = false;
    try { ok = !(await authClient.signOut()).error; } catch { ok = false; }
    if (!ok) { setBusy(false); setError(true); return; }
    router.push(`/signup?next=${encodeURIComponent(next)}`);
    router.refresh();
  }
  return (
    <>
      <button type="button" className="mt-1 text-sm text-accent hover:underline disabled:opacity-50" disabled={busy} data-testid="buy-change-email" onClick={change}>{label}</button>
      {error && <p role="alert" className="mt-1 text-sm text-bad">{failed}</p>}
    </>
  );
}
