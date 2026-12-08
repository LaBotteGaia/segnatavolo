import { useEffect, useRef, type ButtonHTMLAttributes } from 'react';

/** Pressione prolungata senza eseguire anche il tocco di arrivo/liberazione. */
export function LiveTableButton({ onHold, onClick, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { onHold: () => void }) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const suppressed = useRef(false);
  const origin = useRef<{ x: number; y: number } | null>(null);
  const cancel = () => { if (timer.current !== null) clearTimeout(timer.current); timer.current = null; };
  useEffect(() => cancel, []);
  return <button {...props}
    onPointerDown={(e) => {
      if (e.button !== 0) return;
      cancel(); suppressed.current = false; origin.current = { x: e.clientX, y: e.clientY };
      timer.current = setTimeout(() => { suppressed.current = true; onHold(); }, 600);
    }}
    onPointerMove={(e) => { if (origin.current && Math.hypot(e.clientX - origin.current.x, e.clientY - origin.current.y) > 10) { cancel(); suppressed.current = true; } }}
    onPointerUp={cancel} onPointerCancel={() => { cancel(); suppressed.current = true; }} onPointerLeave={cancel}
    onContextMenu={(e) => { e.preventDefault(); cancel(); suppressed.current = true; onHold(); }}
    onClick={(e) => { if (suppressed.current) { e.preventDefault(); return; } onClick?.(e); }}
  />;
}
