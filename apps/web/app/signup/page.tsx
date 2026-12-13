import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AuthForm, Logo } from '@/components/auth/auth-form';
import { LocaleSwitcher } from '@/components/locale-switcher';
import { signupAllowed } from '@/lib/limits';
import { getSession } from '@/lib/session';
import { getT } from '@/lib/i18n/server';
import { formatEuro } from '@/components/marketing/format';
import { priceInfo } from '@/lib/billing/price';
import { checkBrief, trackSignupStarted } from '@/lib/hosted/data';
import { isHosted, verifiedCheckEmail } from '@/lib/hosted/server';
import { checkTokenFromNext, purchaseFromNext, safeNext } from '@/lib/hosted/safe-next';
import { getI18n } from '@/lib/i18n/server';

export async function generateMetadata() {
  return { title: (await getT()).auth.signupPageTitle };
}
export default async function SignupPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const next = safeNext(typeof sp.next === 'string' ? sp.next : null);
  if (await getSession()) redirect(next ?? '/w');
  if (!signupAllowed()) {
    const t = (await getT()).auth.closed;
    return (
      <main className="relative flex min-h-screen items-center justify-center px-4">
        <LocaleSwitcher className="absolute right-4 top-4" />
        <div className="w-full max-w-sm text-center">
          <Logo />
          <h1 className="mt-5 text-xl font-semibold tracking-tight">{t.title}</h1>
          <p className="mt-2 text-sm text-muted">{t.text}</p>
          <p className="mt-6 text-sm"><Link className="text-accent hover:underline" href="/login">{t.toLogin}</Link></p>
        </div>
      </main>
    );
  }
  // Kauf aus einem Schnell-Check: E-Mail aus dem (bestätigten) Check vorbelegen; Token steht im Rücksprung-Ziel
  const hosted = isHosted();
  const token = hosted ? checkTokenFromNext(next) : null;
  const { t: all, locale } = await getI18n();
  const t = all.auth;
  // Registrierung aus der Kaufstrecke: Produkt, Domain und Preis bleiben sichtbar (Schritt 1 von 3)
  const buy = hosted ? purchaseFromNext(next) : null;
  let purchase: { product: string } | null = null;
  if (buy) {
    const check = buy.checkToken ? await checkBrief(buy.checkToken) : null;
    const tierName = all.check.buy[buy.tier];
    const name = buy.kind === 'remeasure' ? all.buy.remeasureTitle(tierName) : tierName;
    purchase = { product: t.purchase.product(name, check?.domain ?? '', formatEuro(priceInfo(buy.tier, buy.kind).netCents, locale)) };
    // Funnel: Registrierung aus der Kaufstrecke geöffnet – nur für einen fertigen Check, einmal je Check (ohne Nutzerdaten)
    if (buy.checkToken && check?.status === 'ready') await trackSignupStarted(buy.checkToken, buy.tier).catch(() => {});
  }
  return <AuthForm mode="signup" next={next} hosted={hosted} defaultEmail={token ? await verifiedCheckEmail(token) : null}
    intro={token || next?.startsWith('/kaufen') ? t.signupForReport : undefined} purchase={purchase} />;
}
