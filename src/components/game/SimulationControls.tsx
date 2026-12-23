import { Camera, CircleDashed, Pause, Play, RotateCcw, Ruler, Sun } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toggleSizes } from '../../app/actions';
import { SECONDS_PER_DAY } from '../../simulation/orbitalPhysics';
import { runtime } from '../../simulation/runtime';
import { useUi } from '../../store/uiStore';
import { SPEEDS, useUniverse } from '../../store/universeStore';
import { IconButton } from '../ui/Button';

const speedLabel = (s: number) => (s === 0.25 ? '¼×' : `${s}×`);

function DayCounter() {
  const [day, setDay] = useState(1);
  useEffect(() => {
    const t = setInterval(() => setDay(Math.floor(runtime.time / SECONDS_PER_DAY) + 1), 500);
    return () => clearInterval(t);
  }, []);
  return <span className="min-w-[66px] px-1 text-sm whitespace-nowrap text-soft tabular-nums">Day {day.toLocaleString('en')}</span>;
}

/** The ruler. On a phone it moves to the top while a panel covers the other controls. */
export function SizesButton({ className }: { className?: string }) {
  const comparing = useUi((s) => s.view === 'sizes' || s.realSizes);
  const empty = useUniverse((s) => s.planets.length === 0);
  return <IconButton label="Compare real sizes" pressed={comparing} disabled={empty} className={className} onClick={toggleSizes}><Ruler size={19} /></IconButton>;
}

export function SimulationControls({ compact, camera }: { compact?: boolean; camera?: boolean }) {
  const { paused, speed, showOrbits, showHabitableZone, togglePaused, setSpeed, toggleOrbits, toggleHabitableZone } = useUniverse();
  const setView = useUi((s) => s.setView);
  const cycle = () => setSpeed(SPEEDS[(SPEEDS.indexOf(speed as (typeof SPEEDS)[number]) + 1) % SPEEDS.length]!);
  return (
    <div role="group" aria-label="Simulation" className="flex items-center gap-0.5 p-1.5">
      <IconButton label={paused ? 'Resume time' : 'Pause time'} onClick={togglePaused}>{paused ? <Play size={19} className="fill-current" /> : <Pause size={19} className="fill-current" />}</IconButton>
      {!compact && <DayCounter />}
      {compact ? (
        <button type="button" onClick={cycle} aria-label={`Speed ${speedLabel(speed)}. Change speed`} className="h-11 w-11 rounded-xl tabular-nums hover:bg-raised">{speedLabel(speed)}</button>
      ) : (
        <div role="radiogroup" aria-label="Speed" className="flex">
          {SPEEDS.map((s) => (
            <button key={s} type="button" role="radio" aria-checked={speed === s} onClick={() => setSpeed(s)}
              className={`h-11 min-w-11 rounded-xl px-1.5 tabular-nums ${speed === s ? 'bg-raised-2 text-star' : 'text-soft hover:bg-raised hover:text-paper'}`}>
              {speedLabel(s)}
            </button>
          ))}
        </div>
      )}
      <span className="mx-1 h-6 w-px bg-line" />
      <IconButton label="Show habitable zone" pressed={showHabitableZone} onClick={toggleHabitableZone}><Sun size={19} /></IconButton>
      <IconButton label="Show orbits" pressed={showOrbits} onClick={toggleOrbits}><CircleDashed size={19} /></IconButton>
      <SizesButton />
      {camera && <IconButton label="Take a picture" onClick={() => useUi.getState().setPhoto(true)}><Camera size={19} /></IconButton>}
      <IconButton label="Reset camera" onClick={() => setView('system')}><RotateCcw size={18} /></IconButton>
    </div>
  );
}
