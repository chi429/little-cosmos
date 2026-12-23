import { Dices, Music, Play, Plus, Undo2 } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { playMusic, tryNote } from '../../app/actions';
import { sound } from '../../audio/engine';
import {
  ACCENTS, NOTES_PER_LAP, TUNE_RANGE, VOICE_LABELS, hums, isTuned, noteName, orbitMusic, randomTune, stepOf, tuneOf, voiceOf,
} from '../../simulation/music';
import { useSettings } from '../../store/settingsStore';
import { useUniverse } from '../../store/universeStore';
import type { Planet, Voice } from '../../types/planet';
import { clamp } from '../../utils/math';
import { Button } from '../ui/Button';

const ICONS: Record<Voice, ReactNode> = {
  wood: <><path d="M6 7v18M13 9v14M20 11v10M27 13v6" strokeWidth="3.4" /><path d="M2.500 12 29.500 14.500M2.500 20 29.500 17.500" strokeWidth="1.2" /></>,
  bell: <path d="M16 5v2.500M8 23c2.500-2.500 2-6 2.500-9.500.4-3.500 2.500-6 5.500-6s5.100 2.500 5.500 6c.5 3.500 0 7 2.500 9.500zM13.500 26c1.200 1.500 3.800 1.500 5 0" />,
  harp: <path d="M8 27V7c5-3 8 4 17 1C25 17 18 24 8 27M13 7v17.500M18 9v12" />,
  glass: <path d="M9 5h14l-1 8c-.5 3.500-3 5.500-6 5.500S10.500 16.500 10 13zM16 18.500V27M11 27h10M9.700 10.500h12.600" />,
  horn: <path d="M4 14v4M4 16h12c4 0 7-2.500 11-7v14c-4-4.500-7-7-11-7M10 16v5.500h5V16" />,
  crystal: <path d="M16 4l8 8-8 16-8-16zM8 12h16M16 4l-3.500 8L16 28l3.500-16z" />,
};

const [LOW, HIGH] = TUNE_RANGE;
const LEVELS = HIGH - LOW + 1;
/** Where a note sits on the pad, from the top. */
const height = (note: number) => ((HIGH - note + 0.5) / LEVELS) * 100;
const across = (beat: number) => ((beat + 0.5) / NOTES_PER_LAP) * 100;

const setTune = (id: string, change: (tune: number[]) => number[]) => {
  const { planets, updatePlanet } = useUniverse.getState();
  const p = planets.find((q) => q.id === id);
  if (p) updatePlanet(id, { tune: change([...tuneOf(p)]) });
};

/** Eight notes on a thread. Draw across them, or move them one at a time. */
function TunePad({ planet, lit }: { planet: Planet; lit: number | null }) {
  const pad = useRef<HTMLDivElement>(null);
  const last = useRef<{ beat: number; note: number } | null>(null);
  const tune = tuneOf(planet);

  const put = (beat: number, note: number) => {
    const p = useUniverse.getState().planets.find((q) => q.id === planet.id);
    if (!p || tuneOf(p)[beat] === note) return false;
    setTune(planet.id, (t) => t.with(beat, note));
    return true;
  };
  const draw = (e: PointerEvent) => {
    const r = pad.current!.getBoundingClientRect();
    const beat = clamp(Math.floor(((e.clientX - r.left) / r.width) * NOTES_PER_LAP), 0, NOTES_PER_LAP - 1);
    const note = clamp(HIGH - Math.floor(((e.clientY - r.top) / r.height) * LEVELS), LOW, HIGH);
    const from = last.current ?? { beat, note };
    // A quick finger can cross several notes between one event and the next.
    const steps = Math.abs(beat - from.beat);
    for (let i = 1; i < steps; i++) put(from.beat + Math.sign(beat - from.beat) * i, Math.round(from.note + ((note - from.note) * i) / steps));
    const moved = put(beat, note);
    if (moved || !last.current || beat !== from.beat) tryNote(planet.id, beat);
    last.current = { beat, note };
  };
  const nudge = (e: KeyboardEvent, beat: number) => {
    const now = tune[beat]!;
    const to = { ArrowUp: now + 1, ArrowRight: now + 1, ArrowDown: now - 1, ArrowLeft: now - 1, Home: LOW, End: HIGH }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    if (put(beat, clamp(to, LOW, HIGH))) tryNote(planet.id, beat);
  };

  return (
    <div
      ref={pad}
      role="group" aria-label="Tune"
      className="relative h-38 cursor-pointer touch-none overflow-hidden rounded-xl bg-raised"
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        last.current = null;
        draw(e);
      }}
      onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) draw(e); }}
      onPointerUp={() => { last.current = null; }}
      onPointerCancel={() => { last.current = null; }}
    >
      <div aria-hidden="true" className="absolute inset-0"
        style={{ backgroundImage: 'radial-gradient(circle, rgb(243 234 215 / 0.17) 1.3px, transparent 1.8px)', backgroundSize: `${100 / NOTES_PER_LAP}% ${100 / LEVELS}%` }} />
      <svg aria-hidden="true" className="absolute inset-0 size-full" viewBox="0 0 100 100" preserveAspectRatio="none" fill="none">
        <polyline points={tune.map((n, i) => `${across(i)},${height(n)}`).join(' ')} stroke={planet.color} strokeOpacity="0.8" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </svg>
      {tune.map((note, beat) => (
        <div
          key={beat} role="slider" tabIndex={0} aria-label={`Note ${beat + 1}`} aria-orientation="vertical"
          aria-valuemin={1} aria-valuemax={LEVELS} aria-valuenow={note - LOW + 1} aria-valuetext={`${noteName(stepOf(planet, beat))}, ${note - LOW + 1} of ${LEVELS}`}
          onKeyDown={(e) => nudge(e, beat)}
          className="absolute inset-y-0 rounded-lg -outline-offset-2"
          style={{ left: `${(beat / NOTES_PER_LAP) * 100}%`, width: `${100 / NOTES_PER_LAP}%` }}
        >
          <span
            data-lit={lit === beat}
            className="absolute left-1/2 -translate-1/2 rounded-full bg-paper transition-[top,background-color,box-shadow,scale] duration-150 data-[lit=true]:scale-135 data-[lit=true]:bg-star data-[lit=true]:shadow-[0_0_14px_3px_rgb(242_200_121/0.55)]"
            style={{ top: `${height(note)}%`, width: 11 + ACCENTS[beat]! * 7, height: 11 + ACCENTS[beat]! * 7 }}
          />
        </div>
      ))}
    </div>
  );
}

/** The note a world is playing out in space, for as long as it takes to notice. */
function useBeat(id: string, on: boolean) {
  const [beat, setBeat] = useState<number | null>(null);
  useEffect(() => {
    if (!on) return setBeat(null);
    let frame = 0;
    const look = () => {
      const r = orbitMusic.ripples.get(id)?.at(-1);
      setBeat(r && r.age < 0.5 ? r.beat : null);
      frame = requestAnimationFrame(look);
    };
    look();
    return () => cancelAnimationFrame(frame);
  }, [id, on]);
  return beat;
}

const NOTE_MS = 290;

function Controls({ planet }: { planet: Planet }) {
  const update = useUniverse((s) => s.updatePlanet);
  const music = useSettings((s) => s.music);
  /** How far through the tune a try-out has got. */
  const [trying, setTrying] = useState<number | null>(null);
  useEffect(() => {
    if (trying === null) return;
    tryNote(planet.id, trying);
    const t = setTimeout(() => setTrying(trying + 1 < NOTES_PER_LAP ? trying + 1 : null), NOTE_MS);
    return () => clearTimeout(t);
  }, [trying, planet.id]);
  const far = hums(planet);
  const tuned = isTuned(planet);
  // A hum is one note, and none of these.
  const beat = useBeat(planet.id, music && (tuned || !far));
  const voice = far && !tuned ? null : voiceOf(planet);

  return (
    <div className="flex flex-col gap-3 pt-1 pb-4">
      <div className="-mx-1 grid grid-cols-6" role="group" aria-label="Instrument">
        {(Object.keys(VOICE_LABELS) as Voice[]).map((v) => (
          <button key={v} type="button" aria-pressed={v === voice} onClick={() => { update(planet.id, { voice: v }); setTrying(0); }}
            className={`flex min-h-16 min-w-0 flex-col items-center justify-center gap-1 rounded-xl py-1.5 text-[13px] leading-tight transition-colors ${v === voice ? 'bg-raised-2 text-star' : 'text-soft hover:bg-raised hover:text-paper'}`}>
            <svg viewBox="0 0 32 32" className="size-8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONS[v]}</svg>
            {VOICE_LABELS[v]}
          </button>
        ))}
      </div>
      <div>
        <TunePad planet={planet} lit={trying ?? beat} />
        <div className="mt-1 flex items-center">
          <Button tone="quiet" className="-ml-2 px-3 text-sm" icon={<Play size={16} />}
            onClick={() => {
              // Muted, nothing would seem to happen.
              useSettings.getState().set({ soundOn: true });
              sound.unlock();
              setTrying(0);
            }}>Listen</Button>
          <Button tone="quiet" className="px-3 text-sm" icon={<Dices size={16} />} onClick={() => { setTune(planet.id, () => randomTune()); setTrying(0); }}>Shuffle</Button>
          {tuned && <Button tone="quiet" className="-mr-3 ml-auto px-3 text-sm text-soft" icon={<Undo2 size={16} />} onClick={() => update(planet.id, { voice: null, tune: null })}>Reset</Button>}
        </div>
        <p className="mt-1 text-sm text-soft">
          {!far ? 'Draw across the dots to make a tune. It plays once every lap, higher and quicker the closer this world is.'
            : tuned ? 'Draw across the dots to make a tune. This far out it plays slowly, one note at a time.'
              : 'This far out it hums one long, low note. Pick an instrument or draw a tune, and it plays that instead.'}
        </p>
      </div>
      {!music && <Button icon={<Music size={17} />} onClick={() => playMusic(true)}>Play all the worlds</Button>}
    </div>
  );
}

/** Stays open from one world to the next, even on phones, where the panel closes in between. */
let leftOpen = false;

/** What a world plays as it goes round: its instrument, and the eight notes of a lap. */
export function MusicControls({ planet }: { planet: Planet }) {
  const [open, setOpen] = useState(leftOpen);
  return (
    <details open={open} className="group border-t border-line pt-2" onToggle={(e) => setOpen((leftOpen = e.currentTarget.open))}>
      <summary className="flex min-h-11 list-none items-center gap-3 font-display text-lg">
        Music
        <span className="ml-auto font-sans text-[15px] text-soft">{hums(planet) && !isTuned(planet) ? 'Low hum' : VOICE_LABELS[voiceOf(planet)]}</span>
        <Plus size={17} className="text-soft transition-transform group-open:rotate-45" />
      </summary>
      {open && <Controls key={planet.id} planet={planet} />}
    </details>
  );
}
