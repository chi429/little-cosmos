import { useSyncExternalStore } from 'react';
import { useUi } from '../store/uiStore';

const TOUCH = matchMedia('(pointer: coarse)').matches;
/** Opened from the home screen, where there is no browser round the game. Asked once: full screen itself can match later. */
const FROM_HOME_SCREEN = matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches
  || (navigator as { standalone?: boolean }).standalone === true;

const subscribe = (changed: () => void) => {
  document.addEventListener('fullscreenchange', changed);
  return () => document.removeEventListener('fullscreenchange', changed);
};

/** Some phones only let videos fill the screen. There, the way to lose the browser's bars is the home screen. */
export function useFullScreen() {
  const on = useSyncExternalStore(subscribe, () => !!document.fullscreenElement);
  const possible = !!document.fullscreenEnabled;
  const explain = () => useUi.getState().open('home-screen');
  return {
    on,
    possible,
    /** Whether there is anything to gain here. */
    offered: TOUCH && !FROM_HOME_SCREEN,
    toggle: () => {
      if (on) void document.exitFullscreen();
      else if (possible) document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(explain);
      else explain();
    },
  };
}
