import alertSound from "@food/assets/audio/alert.mp3";

/**
 * The "new booking" ring shared by the contractor app and the admin panel.
 *
 * Browsers only let a page make sound after the person has touched it, and that permission
 * belongs to the element that was unlocked — so there is one element, unlocked on the first
 * tap or key press.
 */
let audio = null;
let unlocked = false;

const getAudio = () => {
  if (!audio) {
    audio = new Audio(alertSound);
    audio.preload = "auto";
  }
  return audio;
};

const unlock = () => {
  if (unlocked) return;
  const a = getAudio();
  if (!a.paused) return;
  a.muted = true;
  a.play()
    .then(() => {
      a.pause();
      a.currentTime = 0;
      unlocked = true;
    })
    .catch(() => {})
    .finally(() => { a.muted = false; });
};

if (typeof window !== "undefined") {
  window.addEventListener("pointerdown", unlock);
  window.addEventListener("keydown", unlock);
}

/** For the "tap to turn the sound on" button. Resolves once a sound actually played. */
export const enableSound = () => {
  const a = getAudio();
  a.muted = false;
  return a.play().then(() => { unlocked = true; });
};

/**
 * Ring over and over until the returned function is called.
 * `onBlocked(true)` means the browser refused to play.
 */
export const startRinging = (onBlocked) => {
  const a = getAudio();
  const play = () => {
    a.muted = false;
    a.currentTime = 0;
    a.play().then(() => onBlocked?.(false)).catch(() => onBlocked?.(true));
    navigator.vibrate?.([300, 150, 300]);
  };
  play();
  const timer = setInterval(play, 2500);
  return () => {
    clearInterval(timer);
    a.pause();
  };
};
