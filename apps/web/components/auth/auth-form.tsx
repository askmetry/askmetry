'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { authClient } from '@/lib/auth-client';
import { AskmetryMark } from '@/components/askmetry-mark';
import { useI18n } from '@/lib/i18n/client';
import { LocaleSwitcher } from '@/components/locale-switcher';

/** Ziel der Bestätigungsmail: Hinweisseite, die nach der automatischen Anmeldung zum Rücksprung-Ziel weiterleitet. */
const verifyTarget = (next: string | null) => `/email-bestaetigen${next ? `?next=${encodeURIComponent(next)}` : ''}`;

/**
 * Anmelden/Registrieren. `next` = geprüfter relativer Rücksprung (safeNext). Gehostet (`hosted`): Die Registrierung meldet
 * sofort an und geht direkt zu `next` weiter (die Bestätigungsmail kommt trotzdem, sperrt aber nichts); kein Namensfeld
 * (der Name ist der Teil vor dem @); „Passwort vergessen?“ ist sichtbar; `defaultEmail` kommt z. B. aus dem Schnell-Check.
 * `purchase` (Registrierung aus der Kaufstrecke): Schrittanzeige, Frage nach der Lieferadresse statt „Konto erstellen“ und
 * die Zeile mit Produkt und Preis, damit beides auf dem Weg zur Zahlung sichtbar bleibt.
 */
export function AuthForm({ mode, allowSignup = true, next = null, hosted = false, defaultEmail, intro, purchase = null }: {
  mode: 'login' | 'signup'; allowSignup?: boolean; next?: string | null; hosted?: boolean; defaultEmail?: string | null; intro?: string;
  purchase?: { product: string } | null;
}) {
  const router = useRouter();
  const { t: all } = useI18n();
  const t = all.auth;
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [exists, setExists] = useState(false);
  const q = next ? `?next=${encodeURIComponent(next)}` : '';

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setExists(false);
    setBusy(true);
    const f = new FormData(e.currentTarget);
    const email = String(f.get('email') ?? '').trim();
    const password = String(f.get('password') ?? '');
    // callbackURL nur bei der Registrierung (Ziel des Links in der Bestätigungsmail). Bei der Anmeldung würde better-auth
    // nach dem Login dorthin weiterleiten – ein noch unbestätigtes, aber gültiges Konto landete dann auf „Bitte bestätige
    // deine E-Mail-Adresse“ statt auf `next`.
    const callbackURL = hosted ? verifyTarget(next) : undefined;
    const res = mode === 'login'
      ? await authClient.signIn.email({ email, password })
      : await authClient.signUp.email({ email, password, name: String(f.get('name') ?? '').trim() || email.split('@')[0]!, ...(callbackURL ? { callbackURL } : {}) });
    setBusy(false);
    if (res.error) {
      const code = res.error.code ?? '';
      // Gehostet, Adresse schon vergeben: mit demselben Passwort einfach anmelden (wer es kennt, darf rein). Sonst der Weg
      // zu Anmeldung und Passwort-Reset – mehr als „mit diesen Daten kein neues Konto“ verrät die Meldung nicht.
      if (hosted && mode === 'signup' && (code === 'USER_ALREADY_EXISTS' || code === 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL')) {
        setBusy(true);
        const again = await authClient.signIn.email({ email, password });
        setBusy(false);
        if (!again.error) { router.push(next ?? '/w'); router.refresh(); return; }
        setExists(true);
        return;
      }
      setError(
        code === 'INVALID_EMAIL_OR_PASSWORD' ? t.errors.invalidCredentials
        : code === 'USER_ALREADY_EXISTS' || code === 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL' ? t.errors.userExists
        : code === 'PASSWORD_TOO_SHORT' ? t.errors.passwordTooShort
        : code === 'INVALID_EMAIL' ? t.errors.invalidEmail
        : t.errors.generic,
      );
      return;
    }
    // gehostet wie selbst gehostet: direkt weiter – kein Umweg über das Postfach (die Bestätigungsmail kommt trotzdem)
    router.push(next ?? '/w');
    router.refresh();
  }

  const buying = mode === 'signup' && !!purchase;

  return (
    <main className="relative flex min-h-screen items-center justify-center px-4">
      <LocaleSwitcher className="absolute right-4 top-4" />
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <Logo />
          {buying && <p className="mt-5 text-[13px] font-medium text-muted" data-testid="signup-steps">{t.purchase.steps}</p>}
          <h1 className={`${buying ? 'mt-2' : 'mt-5'} text-xl font-semibold tracking-tight`}>{buying ? t.purchase.title : mode === 'login' ? t.loginTitle : t.signupTitle}</h1>
          <p className="mt-1 text-sm text-muted">{buying ? t.purchase.sub : intro ?? t.tagline}</p>
          {buying && <p className="mt-3 inline-block rounded-lg bg-subtle px-3 py-1.5 text-sm font-medium" data-testid="signup-product">{purchase!.product}</p>}
        </div>
        <form onSubmit={onSubmit} className="space-y-4 rounded-xl border border-border bg-card p-6">
          {mode === 'signup' && !hosted && (
            <div><label className="label" htmlFor="name">{t.name}</label><input className="input" id="name" name="name" autoComplete="name" /></div>
          )}
          <div><label className="label" htmlFor="email">{t.email}</label><input className="input" id="email" name="email" type="email" required autoComplete="email" defaultValue={defaultEmail ?? undefined} /></div>
          <div>
            <label className="label" htmlFor="password">{t.password}</label>
            <input className="input" id="password" name="password" type="password" required minLength={8} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
            {mode === 'signup' && <p className="mt-1 text-xs text-muted">{t.passwordHint}{hosted && !buying ? ` ${t.verifyHint}` : ''}</p>}
            {mode === 'login' && hosted && <p className="mt-1.5 text-right text-sm"><Link className="text-accent hover:underline" href="/passwort-vergessen">{all.account.forgot.link}</Link></p>}
          </div>
          {error && <p role="alert" className="rounded-md bg-subtle px-3 py-2 text-sm text-bad">{error}</p>}
          {exists && (
            <div role="alert" className="rounded-md bg-subtle px-3 py-2 text-sm" data-testid="signup-exists">
              <p>{t.exists.text}</p>
              <p className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1">
                <Link className="font-medium text-accent hover:underline" href={`/login${q}`}>{t.exists.login}</Link>
                <Link className="font-medium text-accent hover:underline" href={`/passwort-vergessen${q}`}>{t.exists.reset}</Link>
              </p>
            </div>
          )}
          <button className="btn btn-primary w-full justify-center" disabled={busy} type="submit">
            {busy ? t.busy : buying ? t.purchase.submit : mode === 'login' ? t.loginTitle : t.signupTitle}
          </button>
        </form>
        <p className="mt-4 text-center text-sm text-muted">
          {mode === 'login'
            ? (allowSignup ? <>{t.noAccount} <Link className="text-accent hover:underline" href={`/signup${q}`}>{t.signupLink}</Link></> : null)
            : <>{t.haveAccount} <Link className="text-accent hover:underline" href={`/login${q}`}>{t.loginLink}</Link></>}
        </p>
      </div>
    </main>
  );
}

export function Logo({ small = false }: { small?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-2 font-semibold tracking-tight ${small ? 'text-[15px]' : 'text-lg'}`}>
      <AskmetryMark size={small ? 22 : 28} />
      Askmetry
    </span>
  );
}

/** Nach dem Klick auf den Bestätigungslink ohne Sitzung in diesem Browser: bestätigt, weiter geht es nach der Anmeldung. */
export function VerifiedNotice({ next }: { next?: string | null }) {
  const { t: all } = useI18n();
  const t = all.account.verify;
  return (
    <main className="relative flex min-h-screen items-center justify-center px-4">
      <LocaleSwitcher className="absolute right-4 top-4" />
      <div className="w-full max-w-sm text-center" data-testid="verified-notice">
        <Logo />
        <h1 className="mt-5 text-xl font-semibold tracking-tight">{t.doneTitle}</h1>
        <p className="mt-2 text-sm text-muted">{t.doneText}</p>
        <Link className="btn btn-primary mt-5 w-full justify-center" href={`/login${next ? `?next=${encodeURIComponent(next)}` : ''}`}>{all.auth.loginTitle}</Link>
      </div>
    </main>
  );
}

/**
 * „Bitte bestätige deine E-Mail-Adresse“ mit „Mail erneut senden“ (auch als eigene Seite /email-bestaetigen).
 * Gehostet sperrt die Bestätigung nichts mehr – die Seite dient dem Link aus der Mail (abgelaufen → neu anfordern).
 */
export function VerifyNotice({ email, next, expired = false }: { email?: string | null; next?: string | null; expired?: boolean }) {
  const { t: all } = useI18n();
  const t = all.account.verify;
  const [state, setState] = useState<'idle' | 'busy' | 'sent'>('idle');
  async function resend(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const to = email ?? String(new FormData(e.currentTarget).get('email') ?? '').trim();
    if (!to) return;
    setState('busy');
    await authClient.sendVerificationEmail({ email: to, callbackURL: verifyTarget(next ?? null) });
    setState('sent');
  }
  return (
    <main className="relative flex min-h-screen items-center justify-center px-4">
      <LocaleSwitcher className="absolute right-4 top-4" />
      <div className="w-full max-w-sm text-center" data-testid="verify-notice">
        <Logo />
        <h1 className="mt-5 text-xl font-semibold tracking-tight">{t.title}</h1>
        {expired && <p role="alert" className="mt-3 rounded-md bg-subtle px-3 py-2 text-sm">{t.expired}</p>}
        <p className="mt-2 text-sm text-muted">{email ? t.text(email) : t.textNoEmail}</p>
        <p className="mt-2 text-sm text-muted">{t.spam}</p>
        <form onSubmit={resend} className="mt-5 space-y-3">
          {!email && <input className="input" name="email" type="email" required autoComplete="email" aria-label={all.auth.email} />}
          <button type="submit" className="btn w-full justify-center" disabled={state === 'busy'}>{t.resend}</button>
          {state === 'sent' && <p role="status" className="text-sm text-good">{t.resent}</p>}
        </form>
        {email && (
          <p className="mt-6 border-t border-border pt-4 text-sm text-muted">
            <Link className="text-accent hover:underline" href={next ?? '/w'}>{t.skip}</Link>
          </p>
        )}
      </div>
    </main>
  );
}
