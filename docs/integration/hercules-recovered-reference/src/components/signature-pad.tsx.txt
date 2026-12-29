import { useRef, useState, type PointerEvent } from "react";
import { Eraser } from "lucide-react";
import { Button } from "@/components/ui/button.tsx";

type Props = {
  /** Called with a PNG blob when the signer lifts the pen, or null when cleared. */
  onChange: (png: Blob | null) => void;
  label: string;
};

/**
 * Real signature capture on a canvas with pointer events (finger, stylus or
 * mouse). Produces a PNG blob; nothing is uploaded from here.
 */
export default function SignaturePad({ onChange, label }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [hasInk, setHasInk] = useState(false);

  const ctx = () => {
    const c = canvas.current;
    const g = c?.getContext("2d");
    if (!c || !g) return null;
    // Match the backing store to the displayed size once, for sharp strokes.
    const ratio = window.devicePixelRatio || 1;
    if (c.width !== Math.round(c.clientWidth * ratio)) {
      c.width = Math.round(c.clientWidth * ratio);
      c.height = Math.round(c.clientHeight * ratio);
      g.scale(ratio, ratio);
    }
    g.lineWidth = 2.2;
    g.lineCap = "round";
    g.lineJoin = "round";
    g.strokeStyle = "#0B2F6B";
    return g;
  };

  const point = (e: PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top] as const;
  };

  const down = (e: PointerEvent<HTMLCanvasElement>) => {
    const g = ctx();
    if (!g) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drawing.current = true;
    const [x, y] = point(e);
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + 0.1, y + 0.1);
    g.stroke();
  };

  const move = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return;
    const g = ctx();
    if (!g) return;
    const [x, y] = point(e);
    g.lineTo(x, y);
    g.stroke();
  };

  const up = () => {
    if (!drawing.current) return;
    drawing.current = false;
    setHasInk(true);
    canvas.current?.toBlob((b) => onChange(b), "image/png");
  };

  const clear = () => {
    const c = canvas.current;
    c?.getContext("2d")?.clearRect(0, 0, c.width, c.height);
    setHasInk(false);
    onChange(null);
  };

  return (
    <div className="space-y-1.5">
      <div className="relative">
        <canvas
          ref={canvas}
          aria-label={label}
          role="img"
          className="h-36 w-full touch-none rounded-lg border-2 border-dashed bg-card"
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          onPointerLeave={up}
        />
        {!hasInk ? <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs text-muted-foreground">Recipient signs here</span> : null}
      </div>
      <div className="flex justify-end">
        <Button type="button" size="sm" variant="ghost" onClick={clear} disabled={!hasInk}>
          <Eraser className="size-3.5" /> Clear signature
        </Button>
      </div>
    </div>
  );
}
