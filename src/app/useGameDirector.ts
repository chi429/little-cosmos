import { useEffect } from 'react';
import { sound } from '../audio/engine';
import { endAgeing, endEclipse, endHearts, playMusic, showFirstLights, toggleSizes } from './actions';
import { endFalling } from './fallenStar';
import { endKindling, noticeFound } from './vanishingStar';
import { endHatching, endRising, toggleDown } from './wildlife';
import { focusPlanet } from '../hooks/useFocusPlanet';
import { ACHIEVEMENTS, MISSIONS } from '../missions/catalog';
import { saveTo } from '../persistence/saveManager';
import { SKIPPABLE_AFTER as AGEING_SKIPPABLE_AFTER, ageing } from '../simulation/ageing';
import { eclipses } from '../simulation/eclipse';
import { firstLights, newlyLit } from '../simulation/firstLights';
import { hatching } from '../simulation/hatching';
import { SKIPPABLE_AFTER, hearts } from '../simulation/hearts';
import { KINDLING_SKIPPABLE, kindling } from '../simulation/kindling';
import { moonMotion } from '../simulation/moons';
import { FALLING_SKIPPABLE, falling } from '../simulation/falling';
import { RISING_SKIPPABLE, rising } from '../simulation/rising';
import { riding, useRide } from '../simulation/ride';
import { runtime } from '../simulation/runtime';
import { wrecks } from '../simulation/wreck';
import { useMissions } from '../store/missionStore';
import { useSettings } from '../store/settingsStore';
import { useUi } from '../store/uiStore';
import { currentWarmth, useUniverse } from '../store/universeStore';
import type { Planet } from '../types/planet';

/** Often enough that closing the browser at any moment loses next to nothing. */
const AUTOSAVE_MS = 1000;

/** Something has the whole screen, so announcements wait. */
const busy = (ui: { spectacle: boolean; photo: boolean; sculpting: boolean }) => ui.spectacle || ui.photo || ui.sculpting || riding();

/** Watches the universe and reacts: mission progress, rewards, autosave, keys. */
export function useGameDirector() {
  useEffect(() => {
    const check = () => {
      // Let a big moment finish before announcing what it earned.
      if (busy(useUi.getState())) return;
      const { planets, selectedId, mode, star } = useUniverse.getState();
      const { completedMission, achievements } = useMissions
        .getState()
        .evaluate(planets, selectedId, mode === 'discovery', currentWarmth(), star);
      for (const id of achievements) {
        const a = ACHIEVEMENTS.find((x) => x.id === id);
        if (a) useUi.getState().toast(a.title, a.description);
      }
      if (completedMission) {
        const { planetId, missionId } = useMissions.getState().progress;
        const { night, setNight } = useUi.getState();
        if (planetId && !MISSIONS[missionId]!.wide) {
          focusPlanet(planetId);
          if (night) setNight(true);
        }
        useUi.getState().open('complete');
        sound.discovery();
      }
    };
    /** A world has lit up. If the player is there, it is time to watch; if not, the moment waits for them. */
    const light = (now: readonly Planet[], before: readonly Planet[]) => {
      for (const p of now) if (p.lights === 0) firstLights.waiting.delete(p.id);
      const lit = newlyLit(now, before);
      if (!lit.length) return;
      for (const p of lit) firstLights.waiting.add(p.id);
      const ui = useUi.getState();
      const { selectedId } = useUniverse.getState();
      const here = lit.find((p) => p.id === selectedId);
      const free = !busy(ui) && !ui.down && !ui.dialog && !ui.tuningOrbit && !ui.tuningTilt && ui.moon === null && !moonMotion.pulling && !wrecks.current;
      if (here && ui.view === 'planet' && free) showFirstLights(here.id);
      else if (!here && !ui.spectacle && ui.dialog !== 'intro') ui.toast(`First lights on ${lit[0]!.name}`, 'Visit it to watch them come on.');
    };
    const a = useUniverse.subscribe((s, p) => {
      if (s.planets !== p.planets) light(s.planets, p.planets);
      if (s.starSelected && s !== p) noticeFound();
      check();
    });
    const b = useMissions.subscribe((s, p) => { if (s.progress !== p.progress) check(); });
    const c = useUi.subscribe((s, p) => { if (busy(p) && !busy(s)) check(); });
    const d = useRide.subscribe((s, p) => { if (riding(p) && !riding(s)) check(); });
    return () => { a(); b(); c(); d(); };
  }, []);

  useEffect(() => {
    let changed = false;
    let savedTime = runtime.time;
    const mark = () => { changed = true; };
    // Only a tab that is being played has anything new to write. An idle one,
    // or one still on the title screen, must not overwrite progress made elsewhere.
    const save = () => {
      if (ageing.current) return; // half way through growing old is no place to come back to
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

  // Anyone who has seen a big moment before can bring the interface back early.
  useEffect(() => {
    const skip = (e: Event) => {
      if (!useUi.getState().spectacle || (e instanceof KeyboardEvent && e.key !== 'Escape')) return;
      if (e instanceof KeyboardEvent) e.preventDefault(); // it has done its work, and leaves nothing else
      // Lanterns take longer to get going, and the first few are worth waiting for.
      if (ageing.current) return ageing.current.age > AGEING_SKIPPABLE_AFTER ? endAgeing() : undefined;
      if (kindling.current) return kindling.current.age > KINDLING_SKIPPABLE ? endKindling() : undefined;
      if (hearts.current) return hearts.current.age > SKIPPABLE_AFTER ? endHearts() : undefined;
      if (hatching.current) return hatching.current.age > 4 ? endHatching() : undefined;
      if (rising.current) return rising.current.age > RISING_SKIPPABLE ? endRising() : undefined;
      if (falling.current) return falling.current.age > FALLING_SKIPPABLE ? endFalling() : undefined;
      const { current: lights } = firstLights;
      if (lights ? lights.age < 6.5 : (eclipses.current?.age ?? wrecks.current?.age ?? Infinity) <= 2.5) return;
      firstLights.finish();
      if (eclipses.current) endEclipse();
      else useUi.getState().setSpectacle(false);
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
      if (useUi.getState().dialog || riding() || e.metaKey || e.ctrlKey || e.altKey) return;
      if (el.closest('input, select, textarea, button, summary, [role="slider"]')) return;
      const u = useUniverse.getState();
      if (e.key === ' ') { e.preventDefault(); u.togglePaused(); }
      else if (e.key === 'o') u.toggleOrbits();
      else if (e.key === 'h') u.toggleHabitableZone();
      else if (e.key === 's') toggleSizes();
      else if (e.key === 'm') playMusic();
      else if (e.key === 'c' && !useUi.getState().spectacle) useUi.getState().setPhoto(!useUi.getState().photo);
      else if (e.key === 'g') toggleDown();
      else if (e.key === 'r') useUi.getState().setView('system');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
