import { useCallback } from 'react';
import { sound } from '../audio/engine';
import { useUi } from '../store/uiStore';
import { useUniverse } from '../store/universeStore';

/** Select a world and glide the camera to it. */
export function focusPlanet(id: string) {
  useUniverse.getState().select(id);
  const ui = useUi.getState();
  if (ui.sheet === 'collapsed') ui.setSheet('half');
  ui.setView('planet');
  sound.select();
}
/** Select a belt and step back to see all of it. */
export function focusBelt(id: string) {
  useUniverse.getState().selectBelt(id);
  const ui = useUi.getState();
  if (ui.sheet === 'collapsed') ui.setSheet('half');
  ui.setView('system');
  sound.select();
}
/** Select the star and move in to see its surface. */
export function focusStar() {
  useUniverse.getState().selectStar();
  const ui = useUi.getState();
  if (ui.sheet === 'collapsed') ui.setSheet('half');
  ui.setView('star');
  sound.select();
}
export const useFocusPlanet = () => useCallback(focusPlanet, []);
