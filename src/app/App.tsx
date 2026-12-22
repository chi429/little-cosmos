import { useState } from 'react';
import { Dialogs } from '../components/game/Dialogs';
import { Hud } from '../components/game/Hud';
import { Intro } from '../components/game/Intro';
import { MissionComplete } from '../components/game/MissionComplete';
import { PlanetLabels } from '../components/game/PlanetLabels';
import { UniverseCanvas } from '../scene/UniverseCanvas';
import { useUi } from '../store/uiStore';
import { Notice } from './ErrorBoundary';
import { useGameDirector } from './useGameDirector';

export function App({ returning }: { returning: boolean }) {
  useGameDirector();
  const dialog = useUi((s) => s.dialog);
  const [lost, setLost] = useState(false);
  const cinematic = dialog === 'intro' || dialog === 'complete';

  if (lost)
    return <Notice title="The view was lost" action>Your device reclaimed its graphics memory. Your universe is safe; reload to carry on.</Notice>;

  return (
    <div className="relative h-full overflow-hidden">
      <UniverseCanvas onLost={() => setLost(true)} />
      {!cinematic && <PlanetLabels />}
      {!cinematic && <Hud />}
      {dialog === 'intro' && <Intro returning={returning} />}
      {dialog === 'complete' && <MissionComplete />}
      <Dialogs />
    </div>
  );
}
