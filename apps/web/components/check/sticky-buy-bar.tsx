'use client';
import { useEffect, useState } from 'react';
import { BuyAnchor } from './buy-anchor';

/** Platz, den die Leiste unten belegt (Höhe der Leiste plus etwas Luft) – so viel Rand bekommt die Seite, solange sie sichtbar ist. */
const BAR_SPACE = 'calc(80px + env(safe-area-inset-bottom))';

/**
 * Feste Kaufleiste am unteren Rand der Ergebnisseite. Sichtbar, sobald der Kopf (`headId`) aus dem Bild gescrollt ist,
 * und wieder weg, sobald die Kaufoptionen (`buyId`) erreicht sind – auch dahinter bleibt sie weg, damit sie am Seitenende
 * nichts verdeckt. Position fixed (kein Layout-Sprung), Abstand für die Safe Area (iPhone), versteckt per `inert` und
 * `visibility`, damit sie dann weder fokussierbar ist noch vorgelesen wird.
 * Solange sie sichtbar ist, bekommt die Seite unten Rand und `scroll-padding-bottom`: Ein per Tab fokussiertes Feld oder
 * ein Knopf rollt dann über die Leiste statt darunter. Der Rand hängt am Seitenende, der sichtbare Inhalt springt nicht.
 * Schmale Bildschirme zeigen den kurzen Text (`textShort`), damit die Leiste einzeilig bleibt.
 */
export function StickyBuyBar({ token, headId, buyId, label, text, textShort, cta }: { token: string; headId: string; buyId: string; label: string; text: string; textShort: string; cta: string }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const head = document.getElementById(headId);
    const buy = document.getElementById(buyId);
    if (!head || !buy || typeof IntersectionObserver === 'undefined') return;
    let headOut = false;
    let buyAhead = true;
    const update = () => setShow(headOut && buyAhead);
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        // Kopf: erst zeigen, wenn er nach oben aus dem Bild ist
        if (e.target === head) headOut = !e.isIntersecting && e.boundingClientRect.bottom <= 0;
        // Kaufoptionen: nur solange sie noch unterhalb des Bildes liegen
        if (e.target === buy) buyAhead = !e.isIntersecting && e.boundingClientRect.top > 0;
      }
      update();
    });
    io.observe(head);
    io.observe(buy);
    return () => io.disconnect();
  }, [headId, buyId]);

  useEffect(() => {
    if (!show) return;
    const root = document.documentElement;
    const body = document.body;
    const before = { scroll: root.style.scrollPaddingBottom, pad: body.style.paddingBottom };
    root.style.scrollPaddingBottom = BAR_SPACE;
    body.style.paddingBottom = BAR_SPACE;
    return () => { root.style.scrollPaddingBottom = before.scroll; body.style.paddingBottom = before.pad; };
  }, [show]);

  return (
    <div role="region" aria-label={label} inert={!show} data-testid="sticky-buy" data-visible={show}
      className={`fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 shadow-card backdrop-blur transition-[transform,visibility] duration-200 motion-reduce:transition-none print:hidden ${show ? 'visible translate-y-0' : 'invisible translate-y-full'}`}
      style={{ paddingBottom: 'env(safe-area-inset-bottom)', paddingLeft: 'env(safe-area-inset-left)', paddingRight: 'env(safe-area-inset-right)' }}>
      <div className="mx-auto flex max-w-[880px] items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        <p className="min-w-0 truncate text-[15px] font-medium" data-testid="sticky-buy-text">
          <span className="sm:hidden">{textShort}</span>
          <span className="hidden sm:inline">{text}</span>
        </p>
        <BuyAnchor token={token} source="bar" className="btn btn-primary shrink-0 justify-center" testId="sticky-buy-cta">{cta}</BuyAnchor>
      </div>
    </div>
  );
}
