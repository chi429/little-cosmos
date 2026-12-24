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
/** Select a world the player picked out. While sizes are being compared, it stays in line with the others. */
export function choosePlanet(id: string) {
  if (useUi.getState().view !== 'sizes') return focusPlanet(id);
  useUniverse.getState().select(id);
  if (useUi.getState().sheet === 'collapsed') useUi.getState().setSheet('half');
  sound.select();
}
/** Select a belt and step back to see all of it. */
export function focusBelt(id: string) {
  useUniverse.getState().selectBelt(id);
  const ui = useUi.getState();
  if (ui.sheet === 'collapsed') ui.setSheet('half');
  ui.setView('system', 'chosen');
  sound.select();
}
/** Select a star and move in to see its surface, and any others beside it, unless sizes are being compared. */
export function focusStar(index = 0) {
  useUniverse.getState().selectStar(index);
  const ui = useUi.getState();
  if (ui.sheet === 'collapsed') ui.setSheet('half');
  if (ui.view !== 'sizes') ui.setView('star');
  sound.select();
}
