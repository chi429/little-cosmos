import { useEffect } from 'react';
import { sound } from '../audio/engine';
import { toggleSizes } from './actions';
import { focusPlanet } from '../hooks/useFocusPlanet';
import { ACHIEVEMENTS } from '../missions/catalog';
import { saveTo } from '../persistence/saveManager';
import { runtime } from '../simulation/runtime';
import { wrecks } from '../simulation/wreck';
import { useMissions } from '../store/missionStore';
import { useSettings } from '../store/settingsStore';
import { useUi } from '../store/uiStore';
import { currentWarmth, useUniverse } from '../store/universeStore';

/** Often enough that closing the browser at any moment loses next to nothing. */
const AUTOSAVE_MS = 1000;

/** Watches the universe and reacts: mission progress, rewards, autosave, keys. */
export function useGameDirector() {
  useEffect(() => {
    const check = () => {
      // Let a big moment finish before announcing what it earned.
      if (useUi.getState().spectacle) return;
      const { planets, selectedId, mode } = useUniverse.getState();
      const { completedMission, achievements } = useMissions
        .getState()
        .evaluate(planets, selectedId, mode === 'discovery', currentWarmth());
      for (const id of achievements) {
        const a = ACHIEVEMENTS.find((x) => x.id === id);
        if (a) useUi.getState().toast(a.title, a.description);
      }
      if (completedMission) {
        const { planetId } = useMissions.getState().progress;
        if (planetId) focusPlanet(planetId);
        useUi.getState().open('complete');
        sound.discovery();
      }
    };
    const a = useUniverse.subscribe(check);
    const b = useMissions.subscribe((s, p) => { if (s.progress !== p.progress) check(); });
    const c = useUi.subscribe((s, p) => { if (p.spectacle && !s.spectacle) check(); });
    return () => { a(); b(); c(); };
  }, []);

  useEffect(() => {
    let changed = false;
    let savedTime = runtime.time;
    const mark = () => { changed = true; };
    // Only a tab that is being played has anything new to write. An idle one,
    // or one still on the title screen, must not overwrite progress made elsewhere.
    const save = () => {
      if (useUi.getState().dialog === 'intro') { changed = false; savedTime = runtime.time; return; }
      if (!useSettings.getState().autosave || (!changed && runtime.time === savedTime)) return;
      changed = false;
      savedTime = runtime.time;
      saveTo('autosave').catch(() => undefined);
    };
    const offUniverse = useUniverse.subscribe(mark);
    const offMissions = useMissions.subscribe(mark);
    const onHide = () => { if (document.hidden) save(); };
    const timer = setInterval(save, AUTOSAVE_MS);
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', save);
    return () => {
      offUniverse();
      offMissions();
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', save);
    };
  }, []);

  // Anyone who has seen a moon break before can bring the interface back early.
  useEffect(() => {
    const skip = (e: Event) => {
      if (!useUi.getState().spectacle || (e instanceof KeyboardEvent && e.key !== 'Escape')) return;
      if ((wrecks.current?.age ?? Infinity) > 2.5) useUi.getState().setSpectacle(false);
    };
    window.addEventListener('pointerdown', skip);
    window.addEventListener('keydown', skip);
    return () => {
      window.removeEventListener('pointerdown', skip);
      window.removeEventListener('keydown', skip);
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (useUi.getState().dialog || e.metaKey || e.ctrlKey || e.altKey) return;
      if (el.closest('input, select, textarea, button, summary, [role="slider"]')) return;
      const u = useUniverse.getState();
      if (e.key === ' ') { e.preventDefault(); u.togglePaused(); }
      else if (e.key === 'o') u.toggleOrbits();
      else if (e.key === 'h') u.toggleHabitableZone();
      else if (e.key === 's') toggleSizes();
      else if (e.key === 'r') useUi.getState().setView('system');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
