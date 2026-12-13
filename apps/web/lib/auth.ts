import 'server-only';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { nextCookies } from 'better-auth/next-js';
import { account, db, session, user, verification } from '@askmetry/db';
import { isHosted } from '@askmetry/core/hosted/config';
import { mailTemplates, sendMail } from '@askmetry/core/mail';
import { trackSignupDone } from '@askmetry/core/hosted/checks';
import { purchaseFromNext, safeNext } from './hosted/safe-next';
import { signupAllowed } from './limits';
import { LOCALE_COOKIE, resolveLocale } from './i18n/config';

/** UI-Sprache der Anfrage (Cookie → Accept-Language) für Auth-Mails. */
function requestLocale(req?: Request): 'de' | 'en' {
  const cookie = req?.headers.get('cookie')?.split(/;\s*/).find((c) => c.startsWith(`${LOCALE_COOKIE}=`))?.split('=')[1];
  return resolveLocale({ cookie, acceptLanguage: req?.headers.get('accept-language') ?? null });
}

// Gehostete Version (ASKMETRY_HOSTED=1): Passwort zurücksetzen per Mail; die Bestätigungsmail geht bei der Registrierung
// weiter raus, sperrt das Konto aber nicht mehr (kein Wechsel ins Postfach vor dem Kauf – das Konto ist sofort angemeldet).
// Folgen, bewusst in Kauf genommen: (1) Die Registrierung meldet eine schon vergebene Adresse als Fehler (better-auth
// antwortet nur mit Pflicht-Bestätigung neutral); die Oberfläche führt dann zu Anmeldung/Passwort-Reset. (2) Berichte gehen
// an die Konto-Adresse, auch unbestätigt – die Kaufseite zeigt sie deshalb deutlich. Die Werbe-Einwilligung des
// Schnell-Checks hängt nicht am Konto (eigenes Double-Opt-in in hosted/checks.ts) und bleibt unberührt.
// (3) Der Bestätigungslink meldet niemanden an (autoSignInAfterVerification aus): Wer sich bei der Adresse vertippt hat,
// schickt den Link an eine fremde Person – sie darf dadurch nicht im Konto des Käufers landen. Wer angemeldet ist, bleibt es.
// Selbst gehostet bleibt alles wie bisher (keine Mails, automatische Anmeldung nach der Registrierung).
const hosted = isHosted();

/** Kauf, aus dem eine Registrierung kam: steht im Rücksprung-Ziel der Bestätigungsmail (/email-bestaetigen?next=/kaufen?…). */
function purchaseFromCallback(callbackURL: unknown) {
  if (typeof callbackURL !== 'string') return null;
  try {
    return purchaseFromNext(safeNext(new URL(callbackURL, 'http://x.invalid').searchParams.get('next')));
  } catch {
    return null;
  }
}

export const auth = betterAuth({
  baseURL: process.env.BETTER_AUTH_URL ?? 'http://localhost:3010',
  secret: process.env.BETTER_AUTH_SECRET,
  database: drizzleAdapter(db, {
    provider: 'pg',
    schema: { user, session, account, verification },
  }),
  // ASKMETRY_ALLOW_SIGNUP=false: keine Selbstregistrierung (auch nicht direkt über die API)
  emailAndPassword: {
    enabled: true, minPasswordLength: 8, autoSignIn: true, disableSignUp: !signupAllowed(),
    ...(hosted ? {
      revokeSessionsOnPasswordReset: true,
      resetPasswordTokenExpiresIn: 60 * 60,
      sendResetPassword: async ({ user: u, url }, req) => {
        await sendMail({ to: u.email, ...mailTemplates.authReset({ lang: requestLocale(req), url }) });
      },
    } : {}),
  },
  ...(hosted ? {
    emailVerification: {
      sendOnSignUp: true,
      autoSignInAfterVerification: false,
      expiresIn: 60 * 60 * 24,
      sendVerificationEmail: async ({ user: u, url }, req) => {
        await sendMail({ to: u.email, ...mailTemplates.authVerify({ lang: requestLocale(req), url }) });
      },
    },
  } : {}),
  // Funnel „Konto angelegt“: genau einmal je Konto, direkt an der Kontoanlage (nicht als aufrufbare Aktion)
  ...(hosted ? {
    databaseHooks: {
      user: {
        create: {
          after: async (u, ctx) => {
            const p = purchaseFromCallback((ctx?.body as { callbackURL?: unknown } | undefined)?.callbackURL);
            await trackSignupDone({ userId: u.id, checkToken: p?.checkToken, tier: p?.tier }).catch(() => {});
          },
        },
      },
    },
  } : {}),
  session: { expiresIn: 60 * 60 * 24 * 30 },
  telemetry: { enabled: false },
  plugins: [nextCookies()],
});
