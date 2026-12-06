"use client";

import { useRef, useEffect, useState } from "react";
import HeroVideo from "@/components/home/HeroVideo";
import { useIsMobile, usePrefersReducedMotion } from "@/hooks/useMediaQuery";
import { HERO_VIDEO } from "@/lib/heroVideo";
import { VolumeX } from "lucide-react";
import {
  motion,
  AnimatePresence,
  useInView,
  useScroll,
  useTransform,
  useSpring,
  useMotionValueEvent,
} from "framer-motion";

// ─── Screen-hole calibration ──────────────────────────────────────────────────
// Both PNGs are 1:1 square canvases.
// Values are % of the TOTAL square image dimensions.
const MACBOOK = {
  // The PNG's screen opening starts at 22.16% (measured off-centre: the centre
  // column runs through the camera notch, which ends lower at 22.88%). At
  // 22.5% a strip of page showed between bezel and video; 22.1% tucks the top
  // edge just under the bezel. Bottom stays at 74%.
  top: "22.1%",
  left: "10%",
  width: "80%",
  height: "51.9%",
  borderRadius: "0.7%",
  imageAspect: "1 / 1" as const,
};

// The desktop mockup's width. Declared once because BOTH the CSS below and the
// zoom maths need it — they were previously written out separately and had to be
// kept in sync by hand.
const DESKTOP_BOX = { min: 300, vw: 0.68, max: 860 };
const DESKTOP_BOX_CSS = `clamp(${DESKTOP_BOX.min}px, ${DESKTOP_BOX.vw * 100}vw, ${DESKTOP_BOX.max}px)`;

// The phone mockup rests at 150vw square, so a quarter of it overhangs each side
// and is clipped by the parent's overflow:hidden. Intentional — it makes the
// device read as large before the zoom starts.
const MOBILE_REST_SIDE = 1.5;

// Screen-hole proportions within the phone mockup (fractions of the square).
const MOBILE_HOLE_W = 0.37;
const MOBILE_HOLE_H = 0.80;

// Small overshoot so rounding never leaves a sliver of background at full zoom.
const FILL_BUFFER = 1.06;

const IPHONE = {
  top: "10%",
  left: "31.5%",
  width: "37%",
  height: "80%",
  borderRadius: "5%",
  imageAspect: "1 / 1" as const,
};
// ─────────────────────────────────────────────────────────────────────────────

export default function MacMonitorSection() {
  const sectionRef = useRef<HTMLDivElement>(null);

  // ─── Smart lazy video loading ────────────────────────────────────────────
  // The video src is withheld until the loader fires `rsd:loaderDone`.
  // This keeps the reel (~2 MB mobile / ~8 MB desktop) from competing with the
  // loader phase.
  // Once the event fires (~1.5 s in), the src is set immediately with
  // preload="auto" so the browser aggressively buffers it in the background —
  // well before the user scrolls down to this section.
  const [videoSrcReady, setVideoSrcReady] = useState(false);
  useEffect(() => {
    // If the loader has already run (SPA navigation back to home), set src now.
    if ((window as Window & { __rsd_loaderDone?: boolean }).__rsd_loaderDone) {
      setVideoSrcReady(true);
      return;
    }
    const onLoaderDone = () => {
      (window as Window & { __rsd_loaderDone?: boolean }).__rsd_loaderDone = true;
      setVideoSrcReady(true);
    };
    window.addEventListener("rsd:loaderDone", onLoaderDone, { once: true });
    return () => window.removeEventListener("rsd:loaderDone", onLoaderDone);
  }, []);

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start start", "end end"],
  });

  // All state declared together — hooks must be in consistent order
  const isMobile = useIsMobile();
  const [mounted, setMounted] = useState(false);
  // Exact scale needed to fill the viewport with the video screen hole.
  // Computed from actual viewport + container dimensions on mount/resize.
  const [maxScaleDesktop, setMaxScaleDesktop] = useState(4.5);
  const [maxScaleMobile, setMaxScaleMobile] = useState(5.5);

  useEffect(() => {
    const recalc = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;

      // ── Desktop: the screen hole must cover the viewport WIDTH ────────
      // Mirrors DESKTOP_BOX_CSS exactly, including the clamp — the previous
      // version used a bare Math.min, so below ~441px it underestimated the
      // container and overestimated the scale needed.
      const boxW = Math.min(Math.max(vw * DESKTOP_BOX.vw, DESKTOP_BOX.min), DESKTOP_BOX.max);
      setMaxScaleDesktop((vw / (boxW * 0.8)) * FILL_BUFFER);

      // ── Mobile: the hole must cover BOTH axes ─────────────────────────
      // Derived from the requirement rather than the hand-tuned 1.8x that used
      // to sit here; hiding the notch is imgOpacity's job, not the scale's.
      const side = vw * MOBILE_REST_SIDE;
      setMaxScaleMobile(
        Math.max(vw / (side * MOBILE_HOLE_W), vh / (side * MOBILE_HOLE_H)) * FILL_BUFFER
      );
    };

    recalc();
    setMounted(true);
    window.addEventListener("resize", recalc);
    return () => window.removeEventListener("resize", recalc);
  }, []);

  // ─── Scale: zoom until the screen-hole FILLS the viewport ───────────────
  // Use a longer scroll range [0, 0.75] so the zoom feels deliberate.
  // The spring stiffness/damping means the value lags slightly behind the
  // scroll position — the wider range ensures it reaches the target.
  const scaleDesktop = useTransform(scrollYProgress, [0, 0.55], [1, maxScaleDesktop]);
  const scaleMobile  = useTransform(scrollYProgress, [0, 0.55], [1, maxScaleMobile]);
  const activeScale  = isMobile ? scaleMobile : scaleDesktop;

  // High stiffness = spring tracks the target almost instantly, no lag
  const smoothScale = useSpring(activeScale, {
    stiffness: 220,
    damping: 30,
    restDelta: 0.001,
  });

  // PNG frame (notch) fades out EARLIER — before the scale is fully done.
  // This hides the notch/corners before the fullscreen video takes over.
  const imgOpacity             = useTransform(scrollYProgress, [0.42, 0.52], [1, 0]);
  // Background NEVER goes dark until the fullscreen video is fully opaque
  // and there is zero reason to see the bg colour anymore
  const bgColor = useTransform(
    scrollYProgress,
    [0.88, 1.0],
    ["var(--bg-base)", "#000000"]
  );
  // ─── Scroll hint visibility ─────────────────────────────────────────────
  const [scrolled, setScrolled] = useState(false);
  useMotionValueEvent(scrollYProgress, "change", (latest) => {
    setScrolled(latest > 0.06);
  });

  // ─── Sound ───────────────────────────────────────────────────────────────
  // The reel asks for sound first. Browsers only allow it after a gesture on
  // the page (scrolling is not one), so on a first visit HeroVideo reports the
  // refusal, the reel carries on muted, and a one-off hint points at the
  // toggle. The reel pauses whenever the section leaves the viewport, so its
  // sound never plays under the projects rail, and resumes on the way back.
  const reducedMotion = usePrefersReducedMotion();
  const sectionInView = useInView(sectionRef);
  const [soundOn, setSoundOn] = useState(true);
  const canToggleSound = HERO_VIDEO.hasAudio && !reducedMotion;
  const videoMuted = !(canToggleSound && soundOn);

  // The toggle shows as soon as the reel is on screen (in the mockup, before
  // the zoom), so sound is discoverable from the start. The hint shows once
  // per visit, the first time the toggle appears with sound off, and fades out
  // on its own. Looping never brings it back.
  // Keyed to the reel itself, not the section: the section enters the viewport
  // well before the screen hole does.
  const holeRef = useRef<HTMLDivElement>(null);
  const reelInView = useInView(holeRef, { amount: 0.3 });
  const toggleVisible = canToggleSound && videoSrcReady && reelInView;
  const [hintVisible, setHintVisible] = useState(false);
  const hintShownRef = useRef(false);
  useEffect(() => {
    if (!toggleVisible || soundOn || hintShownRef.current) return;
    hintShownRef.current = true;
    setHintVisible(true);
    const t = setTimeout(() => setHintVisible(false), 2200);
    return () => clearTimeout(t);
  }, [toggleVisible, soundOn]);

  // ─── Derived device values (safe: defaults to MacBook on SSR) ───────────
  const device    = mounted && isMobile ? IPHONE   : MACBOOK;
  const mockupSrc = mounted && isMobile ? "/assets/homePageImages/iPhone14.png" : "/assets/homePageImages/macbook.png";

  return (
    <section
      ref={sectionRef}
      style={{ height: "300svh" }}
      className="relative w-full"
    >
      <motion.div
        className="sticky top-0 w-full"
        style={{
          height: "100svh",
          backgroundColor: bgColor,
          overflow: "hidden",
        }}
      >
        {/* ── Mockup + video ───────────────────────────────────────────── */}
        {/* paddingTop creates gap between PreHeroSection image and mockup */}
        <div
          className="absolute inset-0 flex items-center justify-center"
          style={{
            paddingTop: mounted && isMobile ? "0vh" : "20vh",
          }}
        >
          <motion.div
            style={{
              scale: smoothScale,
              transformOrigin: "center center",
            }}
          >
            <div
              className="relative"
              style={mounted && isMobile
                ? {
                    // 150vw square — phone body fills ~70% of viewport width
                    // Parent overflow:hidden clips the 25vw overhang each side
                    width: "150vw",
                    height: "150vw",
                  }
                : {
                    width: DESKTOP_BOX_CSS,
                    aspectRatio: device.imageAspect,
                  }
              }
            >
              {/* Screen-hole: video BEHIND the PNG frame (z-0) */}
              <div
                ref={holeRef}
                className="absolute overflow-hidden"
                style={{
                  zIndex: 0,
                  top: device.top,
                  left: device.left,
                  width: device.width,
                  height: device.height,
                  borderRadius: device.borderRadius,
                  background: "#000",
                }}
              >
                {/* Device selection, poster, reduced-motion and load-failure
                    handling all live in HeroVideo. */}
                <HeroVideo ready={videoSrcReady} muted={videoMuted} playing={sectionInView} onSoundBlocked={() => setSoundOn(false)} />
              </div>

              <motion.div
                style={{
                  position: "absolute",
                  inset: 0,
                  zIndex: 10,
                  pointerEvents: "none",
                  userSelect: "none",
                  opacity: imgOpacity,
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={mockupSrc}
                  alt={mounted && isMobile ? "iPhone 14 frame" : "MacBook Pro frame"}
                  draggable={false}
                  fetchPriority="low"
                  style={{
                    width: "100%",
                    height: "100%",
                    objectFit: "contain",
                  }}
                />
              </motion.div>
            </div>
          </motion.div>
        </div>

        {/* ── Scroll Hint ─────────────────────────────────────────────────── */}
        {/* Single element owns both entry (delayed fade-up) and scroll-exit.
            z-20 lifts it above the MacBook's transform stacking context. */}
        <motion.div
          className="absolute bottom-[max(2rem,env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 md:left-auto md:translate-x-0 md:right-8 z-20 flex flex-col items-center md:items-end pointer-events-none"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: scrolled ? 0 : 1, y: scrolled ? 4 : 0 }}
          transition={scrolled
            ? { duration: 0.35, ease: "easeOut" }
            : { delay: 1.2, duration: 0.9, ease: [0.19, 1, 0.22, 1] }
          }
        >
          {/* Desktop */}
          <div className="hidden md:flex flex-col items-center gap-2">
            <span className="f-mono text-xs uppercase tracking-[0.25em] text-black/75 select-none">
              [ scroll to explore ]
            </span>
            <svg width="10" height="14" viewBox="0 0 10 14" fill="none" className="text-black/60">
              <path d="M5 0v12M1 8l4 4 4-4" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </div>
          {/* Mobile / Tablet */}
          <div className="flex md:hidden flex-col items-center gap-1">
            <span className="f-mono text-[10px] uppercase tracking-[0.2em] text-black/70 select-none">
              Scroll
            </span>
            <svg width="10" height="14" viewBox="0 0 10 14" fill="none" className="text-black/60">
              <path d="M5 0v12M1 8l4 4 4-4" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </div>
        </motion.div>

        {/* ── Sound toggle ───────────────────────────────────────────────── */}
        {/* Icon only: a speaker with three bars that dance while sound plays.
            The hint sits beside it, once, and fades within three seconds. */}
        <AnimatePresence>
          {toggleVisible && (
            // Fixed, not absolute: the toggle appears while the section is
            // still scrolling into place, before its sticky frame pins, and an
            // absolute toggle sat below the fold there.
            <motion.div
              className="fixed z-20 bottom-[max(1.5rem,env(safe-area-inset-bottom))] right-[var(--page-px)] flex items-center gap-3"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ duration: 0.35, ease: [0.19, 1, 0.22, 1] }}
            >
              <AnimatePresence>
                {hintVisible && !soundOn && (
                  <motion.span
                    role="status"
                    className="f-mono select-none rounded-full px-3 py-1.5 text-[10px] uppercase tracking-[0.2em] text-white bg-black/55 ring-1 ring-inset ring-white/20 backdrop-blur-md"
                    initial={{ opacity: 0, x: 6 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 6, transition: { duration: 0.4 } }}
                    transition={{ duration: 0.4, ease: [0.19, 1, 0.22, 1] }}
                  >
                    tap for sound
                  </motion.span>
                )}
              </AnimatePresence>
              <motion.button
                type="button"
                onClick={() => setSoundOn((on) => !on)}
                aria-pressed={soundOn}
                aria-label={soundOn ? "Mute video" : "Turn video sound on"}
                className="grid place-items-center size-11 rounded-full text-white bg-black/55 ring-1 ring-inset ring-white/25 backdrop-blur-xl backdrop-saturate-150 shadow-[0_8px_24px_rgba(0,0,0,0.3)] cursor-pointer"
                whileHover={{ scale: 1.06 }}
                whileTap={{ scale: 0.94 }}
              >
                {soundOn ? (
                  <span className="flex items-end gap-[3px] h-3.5" aria-hidden="true">
                    {[0, 0.2, 0.4].map((d) => (
                      <motion.span
                        key={d}
                        className="w-[2.5px] rounded-full bg-current"
                        animate={{ height: ["30%", "100%", "45%", "85%", "30%"] }}
                        transition={{ duration: 1.1, repeat: Infinity, delay: d, ease: "easeInOut" }}
                      />
                    ))}
                  </span>
                ) : (
                  <VolumeX size={16} strokeWidth={1.75} aria-hidden="true" />
                )}
              </motion.button>
            </motion.div>
          )}
        </AnimatePresence>

      </motion.div>
    </section>
  );
}
