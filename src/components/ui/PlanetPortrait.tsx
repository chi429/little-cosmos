import { memo, useEffect, useRef } from 'react';
import { portraits } from '../../scene/planets/portraits';

/** A live picture of a world, drawn by the scene itself. */
export const PlanetPortrait = memo(function PlanetPortrait({
  planetId, resolution, live = false, className = '',
}: { planetId: string; resolution: 112 | 320; live?: boolean; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const entry = { canvas, planetId, size: resolution, live };
    portraits.add(entry);
    return () => { portraits.delete(entry); };
  }, [planetId, resolution, live]);
  return <canvas ref={ref} width={resolution} height={resolution} className={className} aria-hidden="true" />;
});
