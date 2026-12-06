// src/components/home/SignatureBackground.tsx
// The owner's signature, written out slowly behind the home hero: each stroke
// draws in writing order at an even pen speed, the whole thing holds, fades,
// and starts again. Decorative, so hidden from assistive tech and pointer-inert.
"use client";

import { motion } from "framer-motion";
import { SIGNATURE_STROKES, SIGNATURE_VIEWBOX } from "@/data/signature";
import { usePrefersReducedMotion } from "@/hooks/useMediaQuery";

const DRAW = 9; // seconds to write the full signature
const HOLD = 3; // seconds it stays complete
const FADE = 1.5; // seconds to fade out
const REST = 1; // seconds blank before it is written again
const CYCLE = DRAW + HOLD + FADE + REST;
const START_DELAY = 2.2; // after the loader and the headline reveal

const TOTAL = SIGNATURE_STROKES.reduce((a, s) => a + s.len, 0);

// Each stroke's share of the drawing time, proportional to its length, so the
// pen moves at one speed across long loops and short ticks alike. Expressed as
// fractions of one cycle for framer-motion's keyframe `times`.
const TIMINGS = (() => {
  let done = 0;
  return SIGNATURE_STROKES.map((s) => {
    const start = (done / TOTAL) * DRAW;
    done += s.len;
    const end = (done / TOTAL) * DRAW;
    return [0, start / CYCLE, end / CYCLE, (DRAW + HOLD) / CYCLE, (DRAW + HOLD + FADE) / CYCLE, 1];
  });
})();

export default function SignatureBackground({ className = "" }: { className?: string }) {
  const reducedMotion = usePrefersReducedMotion();

  return (
    <div aria-hidden="true" className={`pointer-events-none select-none ${className}`}>
      <svg
        viewBox={SIGNATURE_VIEWBOX}
        className="w-full h-auto"
        fill="none"
        stroke="var(--color-text)"
        strokeWidth={6}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {SIGNATURE_STROKES.map((s, i) =>
          reducedMotion ? (
            <path key={i} d={s.d} />
          ) : (
            <motion.path
              key={i}
              d={s.d}
              initial={{ pathLength: 0, opacity: 0 }}
              animate={{ pathLength: [0, 0, 1, 1, 1, 0], opacity: [1, 1, 1, 1, 0, 0] }}
              transition={{ duration: CYCLE, times: TIMINGS[i], ease: "linear", repeat: Infinity, delay: START_DELAY }}
            />
          )
        )}
      </svg>
    </div>
  );
}
