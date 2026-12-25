import { useState } from 'react';
import { CarryHandles } from '../components/game/CarryHandles';
import { Dialogs } from '../components/game/Dialogs';
import { GroundBar } from '../components/game/GroundBar';
import { Hud } from '../components/game/Hud';
import { Intro } from '../components/game/Intro';
import { MissionComplete } from '../components/game/MissionComplete';
import { RideView } from '../components/game/RideView';
import { PlanetLabels } from '../components/game/PlanetLabels';
import { Sculptor } from '../components/game/Sculptor';
import { Viewfinder } from '../components/game/Viewfinder';
import { VisitorGlint } from '../components/game/Visitors';
import { ZoneHandle } from '../components/game/ZoneHandle';
import { UniverseCanvas } from '../scene/UniverseCanvas';
import { riding, useRide } from '../simulation/ride';
import { useUi } from '../store/uiStore';
import { Notice } from './ErrorBoundary';
import { useGameDirector } from './useGameDirector';

export function App({ returning }: { returning: boolean }) {
  useGameDirector();
  const dialog = useUi((s) => s.dialog);
  const photo = useUi((s) => s.photo);
  const sculpting = useUi((s) => s.sculpting);
  const down = useUi((s) => s.down);
  const inside = useRide(riding);
  const [lost, setLost] = useState(false);
  const cinematic = dialog === 'intro' || dialog === 'complete';

  if (lost)
    return <Notice title="The view was lost" action>Your device reclaimed its graphics memory. Your universe is safe; reload to carry on.</Notice>;

  return (
    <div className="relative h-full overflow-hidden">
      <UniverseCanvas onLost={() => setLost(true)} />
      {!cinematic && !inside && <PlanetLabels />}
      {!cinematic && !inside && <ZoneHandle />}
      {!cinematic && !inside && <CarryHandles />}
      {!cinematic && <Hud />}
      {!cinematic && !inside && <VisitorGlint />}
      {photo && <Viewfinder />}
      {sculpting && <Sculptor />}
      {down && !cinematic && <GroundBar />}
      {inside && !cinematic && <RideView />}
      {dialog === 'intro' && <Intro returning={returning} />}
      {dialog === 'complete' && <MissionComplete />}
      <Dialogs />
    </div>
  );
}
