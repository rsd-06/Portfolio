"use client";

// src/components/home/HeroVideo.tsx
// The hero reel, with the device/motion/failure handling kept in one place so
// MacMonitorSection only has to care about geometry.

import Image from "next/image";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { HERO_VIDEO } from "@/lib/heroVideo";
import { useIsMobile, usePrefersReducedMotion } from "@/hooks/useMediaQuery";

type Props = {
  /**
   * Gate for fetching. The home loader fires `rsd:loaderDone`; until then we
   * keep preload="none" so the reel never competes with the loader phase.
   */
  ready?: boolean;
  /**
   * Whether sound is wanted. The reel tries to play with sound and falls back
   * to muted (reporting it through onSoundBlocked) when the browser refuses.
   */
  muted?: boolean;
  /** Plays while true, pauses while false (e.g. while scrolled off screen). */
  playing?: boolean;
  /** Called when the browser refuses to play with sound (no user gesture yet). */
  onSoundBlocked?: () => void;
  className?: string;
  ariaLabel?: string;
};

type LoaderWindow = Window & { __rsd_loaderDone?: boolean };

/**
 * Resolves once the loader has finished — or immediately when returning to home
 * via client navigation, where the event has already fired.
 *
 * Read as external state rather than mirrored into React state: the flag can
 * already be set before this component mounts, and syncing that in an effect
 * means a synchronous setState and an extra render pass.
 */
function useLoaderDone(initial: boolean) {
  const subscribe = useCallback((onChange: () => void) => {
    const handler = () => {
      (window as LoaderWindow).__rsd_loaderDone = true;
      onChange();
    };
    window.addEventListener("rsd:loaderDone", handler);
    return () => window.removeEventListener("rsd:loaderDone", handler);
  }, []);

  return useSyncExternalStore(
    subscribe,
    () => initial || Boolean((window as LoaderWindow).__rsd_loaderDone),
    () => initial
  );
}

export default function HeroVideo({
  ready = false,
  muted = true,
  playing = true,
  onSoundBlocked,
  className = "w-full h-full object-cover",
  ariaLabel = "Portfolio reel video",
}: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const isMobile = useIsMobile();
  const reducedMotion = usePrefersReducedMotion();
  const loaderDone = useLoaderDone(ready);
  const [failed, setFailed] = useState(false);

  // Fall back to the desktop encode when no mobile variant is configured, so a
  // missing file degrades in quality rather than 404-ing to a black box.
  const sources =
    isMobile && HERO_VIDEO.mobile.length > 0
      ? HERO_VIDEO.mobile
      : HERO_VIDEO.desktop;

  // <source> children are only read when the element loads. Swapping them after
  // a breakpoint flip (rotate, devtools resize) would otherwise leave the old
  // file playing, so key the element to force a remount.
  const sourceKey = sources[0]?.src ?? "none";
  const poster = isMobile ? HERO_VIDEO.posterMobile : HERO_VIDEO.poster;

  const showPosterOnly = reducedMotion || failed;

  // Playback is driven from here rather than the autoplay attribute. Chrome
  // pauses a video that autoplayed muted and is unmuted later without a click,
  // so the reel starts with the sound it wants, and falls back to muted only
  // if the browser refuses. Off screen it is paused, not muted: flipping sound
  // on a running video is what browsers refuse.
  const blockedRef = useRef(onSoundBlocked);
  useEffect(() => { blockedRef.current = onSoundBlocked; }, [onSoundBlocked]);
  useEffect(() => {
    const v = videoRef.current;
    if (!v || !loaderDone) return;
    if (!playing) { v.pause(); return; }
    v.muted = muted;
    // Only NotAllowedError means "no sound without a gesture". An AbortError
    // just means the sources were still loading, so try again once they can.
    let retry: (() => void) | undefined;
    const start = () => {
      v.play().catch((e: DOMException) => {
        if (e.name === "NotAllowedError" && !v.muted) {
          v.muted = true;
          v.play().catch(() => {});
          blockedRef.current?.();
        } else if (e.name === "AbortError") {
          retry = start;
          v.addEventListener("canplay", start, { once: true });
        }
      });
    };
    start();
    return () => { if (retry) v.removeEventListener("canplay", retry); };
  }, [muted, playing, sourceKey, loaderDone]);

  if (showPosterOnly) {
    return (
      <Image
        src={poster}
        alt={ariaLabel}
        fill
        priority={false}
        sizes="100vw"
        className={className.includes("object-") ? className : `${className} object-cover`}
      />
    );
  }

  return (
    <video
      key={sourceKey}
      ref={videoRef}
      muted
      loop
      playsInline
      poster={poster}
      preload={loaderDone ? "auto" : "none"}
      suppressHydrationWarning
      className={className}
      aria-label={ariaLabel}
      // No native controls, download or picture-in-picture, and no right-click
      // "Save video as". The file is still public, so this deters rather than
      // prevents saving it.
      controls={false}
      controlsList="nodownload noplaybackrate noremoteplayback"
      disablePictureInPicture
      disableRemotePlayback
      onContextMenu={(e) => e.preventDefault()}
      onError={() => setFailed(true)}
    >
      {/* Failure is detected on the LAST <source>: the browser tries them in
          order and only reaches the last one's error once every candidate has
          failed. (This used to read networkState right after the sources were
          inserted — but inserting a source sets NETWORK_NO_SOURCE synchronously
          while selection starts, so a healthy video was always declared failed
          and the hero showed the poster instead of the reel.) */}
      {loaderDone &&
        sources.map((s, i) => (
          <source
            key={s.src}
            src={s.src}
            type={s.type}
            onError={i === sources.length - 1 ? () => setFailed(true) : undefined}
          />
        ))}
    </video>
  );
}
