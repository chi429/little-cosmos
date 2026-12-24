import { Check, ChevronDown, ChevronUp } from 'lucide-react';
import { useState } from 'react';
import { runMissionAction, startMission, tuneWorld } from '../../app/actions';
import { focusPlanet } from '../../hooks/useFocusPlanet';
import { useMissionStep } from '../../hooks/useMissionStep';
import { nextMission } from '../../missions/catalog';
import { canAddWater, canSeedLife, canThickenAir } from '../../simulation/terraforming';
import { useMissions } from '../../store/missionStore';
import { useUi } from '../../store/uiStore';
import { useUniverse, useWarmth } from '../../store/universeStore';
import { Button } from '../ui/Button';

function StepAction({ compact }: { compact?: boolean }) {
  const { action, world } = useMissionStep();
  const warmth = useWarmth();
  const watching = useUi((s) => s.moon !== null && s.view === 'planet');
  const night = useUi((s) => s.night && s.view === 'planet');
  const close = useUi((s) => s.view === 'planet');
  const held = useUi((s) => !!s.held);
  const selectedId = useUniverse((s) => s.selectedId);
  if (!action) return null;
  const { kind, label, all } = action;
  // Whatever there is to do with it is on the card in their hand.
  if (held && (kind === 'lift-star' || kind === 'keep-star')) return null;
  if (kind === 'add-moon' && !world) return null;
  if (kind === 'show-moons' && world && ((watching && selectedId === world.id) || !world.moons)) return null;
  if (kind === 'show-night' && night && selectedId === world?.id) return null;
  if (kind === 'tune-world' && selectedId === world?.id) return null;
  // Once started, water, air and life take care of themselves.
  const check = { 'add-water': canAddWater, 'thicken-air': canThickenAir, 'seed-life': canSeedLife }[kind as string];
  if (check && world && !check(world, warmth).ok) return null;
  // Lining moons up and carrying worlds are done by hand, so help is there without being the obvious thing to press.
  const helping = (kind === 'cast-shadow' && close && selectedId === world?.id) || kind === 'carry-world';
  return (
    <Button tone={helping ? 'plain' : 'primary'} className={compact ? 'ml-auto shrink-0 px-3.5 text-sm' : 'w-full'} onClick={() => runMissionAction(kind, all)}>
      {kind === 'cast-shadow' && !helping && world ? `Back to ${world.name}` : label}
    </Button>
  );
}

function Progress({ value }: { value: number }) {
  return (
    <div className="h-[5px] overflow-hidden rounded-full bg-raised-2" role="progressbar" aria-label="Step progress" aria-valuenow={Math.round(value * 100)} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full origin-left rounded-full bg-leaf transition-transform duration-300" style={{ transform: `scaleX(${value})` }} />
    </div>
  );
}

function PausedNote() {
  const paused = useUniverse((s) => s.paused);
  const toggle = useUniverse((s) => s.togglePaused);
  const { step } = useMissionStep();
  if (!paused || step?.timeless) return null;
  return <button type="button" onClick={toggle} className="min-h-11 text-left text-sm text-star underline underline-offset-4">Time is paused. Resume it to continue.</button>;
}

/** Orbit-shaped step counter: each finished step lights a point on the ring. */
function StepRing({ index, total }: { index: number; total: number }) {
  return (
    <svg viewBox="0 0 48 48" className="size-12 shrink-0" role="img" aria-label={`Step ${Math.min(index + 1, total)} of ${total}`}>
      <circle cx="24" cy="24" r="18" fill="none" stroke="currentColor" strokeOpacity="0.2" />
      {Array.from({ length: total }, (_, i) => {
        const a = (i / total) * Math.PI * 2 - Math.PI / 2;
        return (
          <circle key={i} cx={24 + Math.cos(a) * 18} cy={24 + Math.sin(a) * 18} r={i === index ? 4 : 3}
            className={i < index ? 'fill-leaf' : i === index ? 'fill-star' : 'fill-raised-2'} />
        );
      })}
      <text x="24" y="29" textAnchor="middle" className="fill-paper font-display text-[15px]">{Math.min(index + 1, total)}</text>
    </svg>
  );
}

export function MissionPanel() {
  const { def, index, step, status, objective, hint, fraction } = useMissionStep();
  const next = nextMission(useMissions((s) => s.completed));
  const setMode = useUniverse((s) => s.setMode);
  const [open, setOpen] = useState(true);

  if (status === 'complete')
    return (
      <section aria-label="Mission" className="panel settle p-5">
        {next ? (
          <>
            <p className="text-sm text-soft">{def.title} is complete. Next:</p>
            <h2 className="mt-1 text-[28px] leading-tight">{next.title}</h2>
            <p className="mt-2 text-soft">{next.summary}</p>
          </>
        ) : (
          <>
            <h2 className="text-xl">{def.title}, complete</h2>
            <p className="mt-1.5 text-sm text-soft">{def.completion.after}</p>
          </>
        )}
        <div className="mt-4 flex flex-col gap-2">
          {next && <Button tone="primary" onClick={() => startMission(next.id)}>{next.beginLabel}</Button>}
          <Button tone={next ? 'plain' : 'primary'} onClick={() => setMode('free')}>Continue in Free Play</Button>
          <Button tone="quiet" onClick={() => startMission(def.id)}>Play {def.title} again</Button>
        </div>
      </section>
    );

  if (status === 'idle')
    return (
      <section aria-label="Mission" className="panel settle p-5">
        <h2 className="text-[28px] leading-tight">{def.title}</h2>
        <p className="mt-2 text-soft">{def.summary}</p>
        <Button tone="primary" className="mt-5 w-full" onClick={() => startMission(def.id)}>{def.beginLabel}</Button>
      </section>
    );

  return (
    <section aria-label="Mission" className="panel settle p-5">
      <div className="flex items-center gap-3">
        <StepRing index={index} total={def.steps.length} />
        <h2 className="flex-1 text-xl">{def.title}</h2>
        <button type="button" aria-expanded={open} aria-label="Mission details" onClick={() => setOpen(!open)} className="grid size-11 place-items-center rounded-xl hover:bg-raised">
          {open ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
        </button>
      </div>
      {step && (
        <div key={step.id} className="settle mt-3 flex flex-col gap-3">
          <p className="font-medium" data-testid="objective">{objective}</p>
          <p className="text-sm text-soft" aria-live="polite">{hint}</p>
          {fraction !== undefined && fraction > 0 && <Progress value={fraction} />}
          <PausedNote />
          <StepAction />
        </div>
      )}
      {open && (
        <ol className="mt-4 flex flex-col gap-2 border-t border-line pt-4 text-sm">
          {def.steps.map((s, i) => (
            <li key={s.id} className={`flex items-center gap-2.5 ${i === index ? 'text-paper' : 'text-soft'}`} aria-current={i === index ? 'step' : undefined}>
              <span className={`grid size-5 place-items-center rounded-full ${i < index ? 'bg-leaf text-void' : i === index ? 'border-2 border-star' : 'border border-line'}`}>
                {i < index && <Check size={12} strokeWidth={3} />}
              </span>
              {s.label}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/** One or two lines at the top of a phone, so the sky stays visible. */
export function MissionStrip() {
  const { def, index, step, action, status, objective, hint, fraction, planetId, highlight } = useMissionStep();
  const setMode = useUniverse((s) => s.setMode);
  const selectedId = useUniverse((s) => s.selectedId);
  const sheet = useUi((s) => s.sheet);
  const down = useUi((s) => s.down);
  const next = nextMission(useMissions((s) => s.completed));

  if (status === 'complete' && !next)
    return (
      <section aria-label="Mission" className="panel flex items-center gap-3 py-2 pr-2 pl-4">
        <p className="flex-1 text-sm">{def.title} complete</p>
        <Button tone="primary" className="px-3.5 text-sm" onClick={() => setMode('free')}>Free Play</Button>
      </section>
    );
  const offered = status === 'complete' ? next : status === 'idle' ? def : null;
  if (offered)
    return (
      <section aria-label="Mission" className="panel flex items-center gap-3 py-2.5 pr-2.5 pl-4">
        <div className="min-w-0 flex-1">
          <h2 className="text-lg leading-tight">{offered.title}</h2>
          <p className="text-sm text-soft">{offered.teaser}</p>
        </div>
        <Button tone="primary" className="shrink-0 px-3.5 text-sm" onClick={() => startMission(offered.id)}>{offered.beginLabel}</Button>
      </section>
    );
  // The control this step needs lives in the inspector; offer a way back to it.
  const needsInspector = (highlight === 'distance' || highlight === 'eccentricity' || highlight === 'water') && planetId && (selectedId !== planetId || sheet === 'collapsed' || down);
  return (
    <section aria-label="Mission" className="panel py-2.5 pr-2.5 pl-3">
      <div className="flex flex-wrap items-center gap-2.5">
        <StepRing index={index} total={def.steps.length} />
        <div className="min-w-32 flex-1">
          <p className="text-sm leading-snug font-medium" data-testid="objective">{objective}</p>
          <p className="mt-0.5 text-[13px] leading-snug text-soft" aria-live="polite">{hint}</p>
        </div>
        {needsInspector
          ? <Button tone="primary" className="shrink-0 px-3.5 text-sm" onClick={() => { if (step?.partner) tuneWorld(planetId); else focusPlanet(planetId); useUi.getState().setSheet('half'); }}>{step?.partner ? action?.label : highlight === 'water' ? 'Adjust water' : 'Adjust orbit'}</Button>
          : <StepAction compact />}
      </div>
      {fraction !== undefined && fraction > 0 && <div className="mt-2 pr-1"><Progress value={fraction} /></div>}
      <PausedNote />
    </section>
  );
}
