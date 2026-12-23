import { sound } from '../../audio/engine';
import { SKY_TINTS, type SkyTint } from '../../simulation/sky';
import { useUniverse } from '../../store/universeStore';

const css = (c: readonly number[]) => `rgb(${c.map((v) => Math.round(255 * Math.min(1, v) ** 0.6)).join(' ')})`;

/** The colours of the night sky, as little round pieces of it. The real one behind them changes at once. */
export function SkyColors({ className = '' }: { className?: string }) {
  const tint = useUniverse((s) => s.sky.tint);
  const setSky = useUniverse((s) => s.setSky);
  return (
    <div role="group" aria-label="Colours of the night sky" className={`flex flex-wrap sm:gap-1 ${className}`}>
      {(Object.keys(SKY_TINTS) as SkyTint[]).map((t) => {
        const { label, main, accent } = SKY_TINTS[t];
        return (
          <button key={t} type="button" aria-label={label} title={label} aria-pressed={t === tint} onClick={() => { setSky({ tint: t }); sound.select(); }}
            className="grid size-11 place-items-center rounded-full">
            <span className={`size-8 rounded-full ring-offset-2 ring-offset-void transition-transform duration-150 ${t === tint ? 'scale-105 ring-2 ring-star' : 'ring-1 ring-line hover:scale-105'}`}
              style={{ background: `radial-gradient(circle at 62% 36%, ${css(accent)} 0, transparent 34%), radial-gradient(circle at 44% 58%, ${css(main)} 0, transparent 74%), #070b16` }} />
          </button>
        );
      })}
    </div>
  );
}
