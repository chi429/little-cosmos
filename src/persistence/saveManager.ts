import { nextMission } from '../missions/catalog';
import { createProgress } from '../missions/missionEngine';
import { runtime } from '../simulation/runtime';
import { initialMissions, useMissions, type MissionSnapshot } from '../store/missionStore';
import { emptyUniverse, initialUniverse, useUniverse } from '../store/universeStore';
import { LocalStorageAdapter, type PersistenceAdapter, type Slot } from './adapter';
import { SAVE_FORMAT, SAVE_VERSION, SaveError, parseSave, type SaveFile } from './schema';

let adapter: PersistenceAdapter = new LocalStorageAdapter();
export const setPersistenceAdapter = (next: PersistenceAdapter) => {
  adapter = next;
};

export function captureSave(): SaveFile {
  const u = useUniverse.getState();
  const m = useMissions.getState();
  return {
    format: SAVE_FORMAT,
    version: SAVE_VERSION,
    savedAt: new Date().toISOString(),
    clock: Math.round(runtime.time),
    universe: {
      name: u.name, mode: u.mode, star: u.star, sky: u.sky, planets: runtime.withPhases(u.planets), belts: u.belts, dust: u.dust, paused: u.paused,
      speed: u.speed, showOrbits: u.showOrbits, showHabitableZone: u.showHabitableZone,
    },
    missions: {
      progress: m.progress, shelved: m.shelved, completed: m.completed, unlocked: m.unlocked, discoveries: m.discoveries,
    },
  };
}

function apply(save: SaveFile) {
  useMissions.getState().replace(save.missions);
  useUniverse.getState().replace(save.universe);
  runtime.time = save.clock;
}

/** Going back to how a system was never takes away what has been earned since. */
function withEarned(then: MissionSnapshot): MissionSnapshot {
  const now = useMissions.getState();
  const both = <T,>(a: readonly T[], b: readonly T[]) => [...new Set([...a, ...b])];
  const completed = both(then.completed, now.completed);
  const { missionId, status } = then.progress;
  const finished = status === 'active' && ((now.progress.missionId === missionId && now.progress.status === 'complete') || (completed.includes(missionId) && !then.completed.includes(missionId)));
  return {
    ...then, completed,
    progress: finished ? { ...then.progress, status: 'complete' } : then.progress,
    unlocked: both(then.unlocked, now.unlocked), discoveries: both(then.discoveries, now.discoveries),
  };
}

/** Keep what's on screen recoverable before replacing it. */
export async function backup() {
  try {
    await adapter.write('previous', captureSave());
  } catch {
    /* Storage unavailable: carry on without a backup. */
  }
}

/** The player's own system, if there was nowhere to write it down. */
let inHand: SaveFile | null = null;
/** Puts the player's own system by while a story shows them another one. It waits under Load until they go back to it. */
export async function putBy() {
  const save = captureSave();
  try {
    // One that is still waiting there makes way for this one, but it isn't lost.
    const waiting = inHand ?? await adapter.read('own');
    if (waiting) await adapter.write('previous', waiting);
    inHand = null;
    await adapter.write('own', save);
  } catch {
    inHand = save;
  }
}

/** What the player called the system they left behind, if one is waiting for them. */
export const awaitsAtHome = async () => (await peek('own').catch(() => null))?.universe.name ?? null;

export const saveTo = (slot: Slot) => adapter.write(slot, captureSave());

export async function peek(slot: Slot): Promise<SaveFile | null> {
  const raw = slot === 'own' && inHand ? inHand : await adapter.read(slot);
  if (!raw) return null;
  try {
    return parseSave(raw);
  } catch {
    return null;
  }
}

export async function restore(slot: Slot, { keepPrevious = true } = {}): Promise<boolean> {
  const save = await peek(slot);
  if (!save) return false;
  if (keepPrevious) await backup();
  apply(slot === 'previous' || slot === 'own' ? { ...save, missions: withEarned(save.missions) } : save);
  // They are back in it now, so there is nothing left to go back to.
  if (slot === 'own') {
    inHand = null;
    await adapter.remove('own');
  }
  return true;
}

export async function importJson(json: string) {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    throw new SaveError("This file isn't valid JSON.");
  }
  const save = parseSave(data);
  await backup();
  apply(save);
}

export function exportJson(): { filename: string; json: string } {
  const save = captureSave();
  const slug = save.universe.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  // Dated, so a folder of saves stays readable.
  const d = new Date();
  const two = (n: number) => String(n).padStart(2, '0');
  const stamp = `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}`;
  return { filename: `${slug || 'little-cosmos'}-${stamp}.json`, json: JSON.stringify(save, null, 2) };
}

/** Back to the four starting worlds. Unlocks and discoveries are kept. */
export async function resetUniverse(kind: 'initial' | 'empty') {
  await backup();
  const m = useMissions.getState();
  const fresh = initialMissions();
  const next = nextMission(m.completed);
  m.replace({
    ...fresh, progress: next ? createProgress(next.id) : fresh.progress, completed: m.completed, unlocked: m.unlocked, discoveries: m.discoveries,
  });
  useUniverse.getState().replace(kind === 'initial' ? initialUniverse() : emptyUniverse());
}
