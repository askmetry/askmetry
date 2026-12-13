import { NextResponse, type NextRequest } from 'next/server';
import { hashIp, trackSampleOpened } from '@/lib/hosted/data';
import { clientIp, isHosted } from '@/lib/hosted/server';

const TOKEN_RE = /^[A-Za-z0-9_-]{16,128}$/;
const PDF = '/beispiel/standortbestimmung-beispiel.pdf';

/**
 * Ziel des Links „Beispielbericht ansehen (PDF)“: zählt den Klick (Funnel sample_report_opened, Quelle aus `von`) und leitet
 * zum statischen PDF weiter. Gezählt wird höchstens einmal je Check und Quelle bzw. – von der Startseite – einmal je
 * IP-Schlüssel und Tag; gespeichert wird nie die IP, nur ihr Hash. Unbekannte Parameter werden ignoriert, die Weiterleitung
 * ist fest (kein offener Redirect).
 */
export async function GET(req: NextRequest) {
  if (!isHosted()) return new NextResponse('Not found', { status: 404 });
  const source = req.nextUrl.searchParams.get('von') ?? '';
  const check = req.nextUrl.searchParams.get('check') ?? '';
  if (source === 'home') {
    const ip = await clientIp();
    await trackSampleOpened({ source, ipHash: ip ? hashIp(ip) : null }).catch(() => {});
  } else if ((source === 'preview' || source === 'card') && TOKEN_RE.test(check)) {
    await trackSampleOpened({ source, checkToken: check }).catch(() => {});
  }
  // relativ umleiten (nicht vom Host-Header abhängig)
  return new NextResponse(null, { status: 302, headers: { Location: PDF, 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' } });
}
