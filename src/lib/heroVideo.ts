// src/lib/heroVideo.ts
//
// Single place to swap the hero reel. The current reel is a 17.4 s montage cut
// twice from one edit list: landscape for tablets and up, portrait for phones,
// same shots and timing, each reframed. Its posters are heroReel*.jpg, not
// hero.jpg (that is the portrait photo used on the home and About pages). To
// replace it, regenerate the four files in public/ (`npm run compress-video`
// with -KeepAudio keeps sound), refresh the posters, and edit the arrays below.
// Nothing else in the app needs to know.
//
// Sources are listed in preference order; the browser picks the first it can
// play, so WebM (smaller) comes before MP4 (universally supported).

export type VideoSource = {
  src: string;
  type: string;
};

export const HERO_VIDEO = {
  /** Shown before the video can paint, under reduced motion, and if loading fails. */
  poster: "/heroReel.jpg",
  /** Portrait poster for phones, cut from the same frame as `poster`. */
  posterMobile: "/heroReelMobile.jpg",

  /**
   * Whether the encodes carry an audio track. Gates the sound toggle on the
   * home page; set false for a silent reel so the toggle never mutes nothing.
   */
  hasAudio: true,

  /**
   * 1920×1080, 17.4 s, with sound: 5.6 MB WebM (VP9/Opus) / 6.1 MB MP4
   * (H.264/AAC). Tablets and larger.
   */
  desktop: [
    { src: "/heroReel.webm", type: "video/webm" },
    { src: "/heroReel.mp4", type: "video/mp4" },
  ] as VideoSource[],

  /**
   * 720×1280 portrait cut of the same edit (same shots, same timing, each
   * reframed for a phone): 3.3 MB WebM / 3.8 MB MP4.
   * Leave this empty if no mobile encode exists: HeroVideo falls back to the
   * desktop list rather than requesting files that aren't there. (It previously
   * pointed at heroVideoMobile.* while those files did not exist, so the hero
   * was a black rectangle on every phone.)
   */
  mobile: [
    { src: "/heroReelMobile.webm", type: "video/webm" },
    { src: "/heroReelMobile.mp4", type: "video/mp4" },
  ] as VideoSource[],
} as const;
