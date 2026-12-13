'use client';
import { useEffect, useRef, useState } from 'react';

/** Marken-Logo als ruhige Kachel (Radius 22 %, weiße Platte) – ohne Logo oder bei Ladefehler die Initiale. */
export function BrandMark({ name, src, size = 20, own = false, className = '' }: { name: string; src?: string | null; size?: number; own?: boolean; className?: string }) {
  const [failed, setFailed] = useState(false);
  const img = useRef<HTMLImageElement>(null);
  // Maßgeblich ist das error-Ereignis. Scheitert das Bild aber, bevor React die Seite übernommen hat (z. B. Logo direkt nach
  // dem Kauf noch nicht abrufbar), kommt kein onError mehr an – dann bliebe ein leeres Feld. Für diesen Fall einmal
  // nachsehen: fertig geladen, aber ohne Breite? Das allein reicht nicht (ein gültiges SVG ohne feste Größe meldet in
  // Firefox ebenfalls naturalWidth 0) – erst wenn auch decode() scheitert, ist das Bild wirklich kaputt.
  useEffect(() => {
    setFailed(false);
    const el = img.current;
    if (!el || !el.complete || el.naturalWidth > 0 || typeof el.decode !== 'function') return;
    let stale = false;
    el.decode().catch(() => { if (!stale) setFailed(true); });
    return () => { stale = true; };
  }, [src]);
  const style = { width: size, height: size, borderRadius: size * 0.22 } as const;
  if (src && !failed) {
    return (
      <span aria-hidden className={`brand-mark inline-flex shrink-0 items-center justify-center overflow-hidden bg-white ${className}`} style={{ ...style, padding: Math.max(1, Math.round(size * 0.1)) }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img ref={img} src={src} alt="" width={size} height={size} loading="lazy" decoding="async" className="size-full object-contain" onError={() => setFailed(true)} />
      </span>
    );
  }
  const initial = (name.trim().match(/[\p{L}\p{N}]/u)?.[0] ?? '?').toUpperCase();
  return (
    <span aria-hidden className={`inline-flex shrink-0 select-none items-center justify-center font-semibold ${own ? 'bg-own-soft text-own' : 'bg-subtle text-muted'} ${className}`}
      style={{ ...style, fontSize: Math.round(size * 0.5) }}>{initial}</span>
  );
}
