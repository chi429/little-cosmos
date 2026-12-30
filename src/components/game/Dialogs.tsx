import { Check, Lock } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createAsteroidBelt, createSun, createWorld, noMoreStars, playMusic, startMission, startThrowing } from '../../app/actions';
import { ACHIEVEMENTS, MISSIONS, giftFrom, hasGift, isAvailable, unlockedBy } from '../../missions/catalog';
import { exportJson, importJson, peek, resetUniverse, restore, saveTo } from '../../persistence/saveManager';
import { SaveError, type SaveFile } from '../../persistence/schema';
import type { Slot } from '../../persistence/adapter';
import { MAX_BELTS } from '../../simulation/belts';
import { MAX_PLANETS, TYPE_INFO } from '../../simulation/planetFactory';
import { useMissions } from '../../store/missionStore';
import { useSettings, type Quality } from '../../store/settingsStore';
import { useUi } from '../../store/uiStore';
import { useUniverse } from '../../store/universeStore';
import type { Find } from '../../simulation/finds';
import type { Sort } from '../../simulation/nature';
import { DEFAULT_STAR, MAX_STARS } from '../../simulation/stars';
import type { PlanetType } from '../../types/planet';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { Slider } from '../ui/Slider';
import { Toggle } from '../ui/Toggle';
import type { Shown } from '../../store/albumStore';
import { Album, AlbumPicture } from './Album';
import { BeltGlyph } from './BeltInspector';
import { CometGlyph } from './CometGlyph';
import { FieldGuide, GuidePage } from './FieldGuide';
import { HomeScreen } from './HomeScreen';
import { StonePage, StoneShelf } from './StoneShelf';
import { StarGlyph } from './StarInspector';
import { TypeGlyph } from './TypeGlyph';
import { WhatsNew } from './WhatsNew';

const done = (title: string, body?: string) => {
  useUi.getState().close();
  useUi.getState().toast(title, body);
};
const afterLoad = (title: string, body?: string) => {
  useUi.getState().setView('system');
  done(title, body);
};

function Row({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-line py-4 first:border-0 first:pt-1">
      <div className="min-w-44 flex-1"><p>{title}</p><p className="text-sm text-soft">{note}</p></div>
      {children}
    </div>
  );
}

function SaveDialog() {
  const [error, setError] = useState('');
  const name = useUniverse((s) => s.name);
  const download = () => {
    const { filename, json } = exportJson();
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return filename;
  };
  const save = async () => {
    const filename = download(); // first, while the browser still counts this as the player's click
    try {
      await saveTo('manual');
      done('Universe saved', `${name} is in this browser and in ${filename}.`);
    } catch {
      setError(`This browser refused to store the save. Keep ${filename} safe instead.`);
    }
  };
  return (
    <Dialog title="Save your universe">
      <Row title="This browser and a file" note="Saved here, and downloaded so you can open it on another device."><Button tone="primary" onClick={save}>Save</Button></Row>
      <Row title="File only" note="Leaves the save in this browser as it was."><Button onClick={() => done('Universe exported', download())}>Export JSON</Button></Row>
      {error && <p role="alert" className="text-hot">{error}</p>}
    </Dialog>
  );
}

function LoadDialog() {
  const file = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  const [saves, setSaves] = useState<Partial<Record<Slot, SaveFile | null>>>({});
  useEffect(() => {
    void Promise.all([peek('manual'), peek('previous'), peek('own')]).then(([manual, previous, own]) => setSaves({ manual, previous, own }));
  }, []);
  const describe = (s: SaveFile | null | undefined, empty: string) =>
    s ? `${s.universe.name}, ${s.universe.planets.length} ${s.universe.planets.length === 1 ? 'world' : 'worlds'}, ${new Date(s.savedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}` : empty;
  const load = async (slot: Slot) => {
    if (await restore(slot)) afterLoad('Universe restored', useUniverse.getState().name);
  };
  const onFile = async (f: File | undefined) => {
    if (!f) return;
    setError('');
    try {
      if (f.size > 1_000_000) throw new SaveError('This file is too large to be a save.');
      await importJson(await f.text());
      afterLoad('Universe loaded', useUniverse.getState().name);
    } catch (e) {
      setError(e instanceof SaveError ? e.message : "This file couldn't be read.");
    }
    if (file.current) file.current.value = '';
  };
  return (
    <Dialog title="Load a universe">
      {saves.own && <Row title="Your own system" note={`${describe(saves.own, '')}. Kept while you are away in The Vanishing Star.`}><Button tone="primary" onClick={() => load('own')}>Go back</Button></Row>}
      <Row title="Your save" note={describe(saves.manual, 'Nothing saved in this browser yet.')}><Button tone="primary" disabled={!saves.manual} onClick={() => load('manual')}>Load</Button></Row>
      <Row title="From a file" note="Open a JSON file you exported earlier.">
        <Button onClick={() => file.current?.click()}>Import JSON</Button>
        <input ref={file} type="file" accept="application/json,.json" className="hidden" aria-label="Save file" onChange={(e) => void onFile(e.target.files?.[0])} />
      </Row>
      <Row title="Previous universe" note={describe(saves.previous, 'Kept automatically whenever you load or start over.')}><Button disabled={!saves.previous} onClick={() => load('previous')}>Restore</Button></Row>
      {error && <p role="alert" className="mb-4 rounded-xl bg-raised p-3 text-hot">{error}</p>}
      <Row title="Start over" note="Your current universe is kept as the previous one.">
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => void resetUniverse('initial').then(() => afterLoad('Back to the beginning', 'Four worlds and one star.'))}>Four worlds</Button>
          <Button onClick={() => void resetUniverse('empty').then(() => afterLoad('An empty sky', 'Add a planet to begin.'))}>Empty sky</Button>
        </div>
      </Row>
    </Dialog>
  );
}

function SettingsDialog() {
  const s = useSettings();
  const options: [Quality, string][] = [['auto', 'Automatic'], ['high', 'High'], ['low', 'Light']];
  return (
    <Dialog title="Settings">
      <fieldset>
        <legend className="mb-2">Graphics</legend>
        <div className="flex gap-1 rounded-xl bg-raised p-1" role="radiogroup" aria-label="Graphics quality">
          {options.map(([v, label]) => (
            <button key={v} type="button" role="radio" aria-checked={s.quality === v} onClick={() => s.set({ quality: v })}
              className={`min-h-11 flex-1 rounded-lg ${s.quality === v ? 'bg-paper font-medium text-void' : 'text-soft hover:text-paper'}`}>{label}</button>
          ))}
        </div>
        <p className="mt-2 text-sm text-soft">Light turns off the glow and lowers surface detail to save battery. Automatic picks it on phones, and on computers that can’t keep up.</p>
      </fieldset>
      <div className="mt-5 flex flex-col gap-3 border-t border-line pt-4">
        <Toggle label="Sound" checked={s.soundOn} onChange={(soundOn) => s.set({ soundOn })} />
        <Toggle label="Music of the orbits" checked={s.music} onChange={(music) => playMusic(music)} />
        <Slider label="Volume" value={s.volume} range={[0, 1]} display={`${Math.round(s.volume * 100)}%`} onChange={(volume) => s.set({ volume })} />
        <Toggle label="Planet names in the scene" checked={s.showLabels} onChange={(showLabels) => s.set({ showLabels })} />
        <Toggle label="Animals on living worlds" note="This is for every world at once. Each has a switch of its own, too." checked={s.showAnimals} onChange={(showAnimals) => s.set({ showAnimals })} />
        <Toggle label="Autosave in this browser" checked={s.autosave} onChange={(autosave) => s.set({ autosave })} />
      </div>
    </Dialog>
  );
}

function HelpDialog() {
  const items: [string, string][] = [
    ['Look around', 'Drag to turn the system. Scroll or pinch to zoom.'],
    ['Visit a world', 'Tap a planet, or pick it from the list. Its settings open beside it.'],
    ['Shape it', 'Every change shows straight away, even while time is paused. Tilt a world, squash it, raise mountains on it, or send it out to the very edge of the star’s pull.'],
    ['See near and far', 'Distances are to scale, so far-off worlds are a very long way out. When they are, tap Inner worlds to move in on the ones near the star, and Whole system to see them all.'],
    ['Compare real sizes', 'Tap the ruler to line your worlds up side by side at their true sizes, next to the star. Tap In orbit to see them go round it at those sizes. The cross puts everything back.'],
    ['Change the star', 'Tap the star to swap it for a red dwarf, a blue giant or even a pulsar. Hotter stars push the warm zone outwards.'],
    ['Give it company', 'Tap the star, then Add a star. A system can have up to three. They circle each other, their light adds up, and every world goes round them all.'],
    ['Shape the land', 'On a solid world, choose Shape it by hand under Landscape. Tap or draw to raise mountains and volcanoes, leave craters or dig seas. Drag the sky, or use two fingers, to turn the world.'],
    ['Move the warm zone', 'Show it with the sun button, then drag its handle in or out. The star heats up or cools down to match. The star’s settings have a slider for it too.'],
    ['Add a belt', 'Rocks circle the star between your worlds, and make way for any world that comes close.'],
    ['Bring it to life', 'Find a mild orbit, add water, then seed life. Too cold? Thicker air holds in warmth.'],
    ['Stay for the night', 'Once life has settled everywhere, lights come on in the dark. See a world’s night side from its settings, and draw on the glowing sea.'],
    ['Meet the animals', 'When life has settled everywhere, eggs appear along the shore. Tap Go down to stand on the world, then tap an egg, and tap it again. Drag to walk about, and tap anyone to say hello.'],
    ['Have a world to yourself', 'Turn off Creatures here in a world’s settings, and it goes quiet. Nobody is lost: they sleep until you turn it on again.'],
    ['Collect stones', 'Go down to a world with solid ground and tap a stone to hear it ring. Pick it up to look closer: at its grains, at what it is made of, and with two tools that real rovers carry. Every kind you find goes on a shelf in Discoveries.'],
    ['Name the moons', 'Pick a moon in a world’s settings and type a name. If it ever breaks up, its rings remember it.'],
    ['Cast shadows', 'Drag a moon between its world and the star, and its shadow falls on the world.'],
    ['Meet the visitors', 'Every few minutes something passes through. When you hear bells, tap the glint to go and see. If you miss one, it will be back.'],
    ['Hear the orbits', 'Turn on the music and every world plays as it goes round. When two of them keep time, light strung between them draws a pattern.'],
    ['Make your own music', 'Open Music in a world’s settings to give it an instrument, then draw its tune with a finger.'],
    ['Let a star grow old', 'In The Red Giant your star swells and its warm zone moves. Drag each living world after it, or tap one to send it. Time waits, so there is no hurry.'],
    ['Take pictures', 'Tap the camera to clear the view. Every picture is saved to your device, and a small copy goes in the album in Discoveries.'],
    ['Make a wallpaper', 'In the camera, tap Wallpaper and choose which screen it is for. Turn and zoom until the frame looks right, then press the big button. Hide the orbits first if you want only the worlds.'],
    ['Fill the whole screen', 'On a phone or tablet, open the menu and tap Full screen. If your phone can’t do that by itself, it shows how to keep the game on your home screen, where it opens without the browser’s bars.'],
    ['Shortcuts', 'Space pauses, O shows orbits, H shows the habitable zone, S compares real sizes, M plays the music, C takes out the camera, G goes down to a world and up again, R resets the view.'],
  ];
  return (
    <Dialog title="How to play">
      <dl className="flex flex-col gap-4">
        {items.map(([t, d]) => <div key={t}><dt className="font-display text-lg">{t}</dt><dd className="text-soft">{d}</dd></div>)}
      </dl>
      <p className="mt-5 border-t border-line pt-4 text-sm text-soft">Distances from the star are to scale with each other. The worlds and the star are drawn far too big beside them, or they would be too small to see, and giants and stars are drawn smaller than life unless you ask for real sizes. Orbits are guided. Temperature and habitability follow simplified game rules inspired by real science, not precise predictions.</p>
    </Dialog>
  );
}

function CollectionDialog() {
  const { unlocked, completed, discoveries, progress } = useMissions();
  const [picture, setPicture] = useState<Shown | null>(null);
  const [page, setPage] = useState<Sort | null>(null);
  const [stone, setStone] = useState<Find | null>(null);
  if (page)
    return <Dialog title="Discoveries" wide leaf={page}><GuidePage id={page} onTurn={setPage} onBack={() => setPage(null)} /></Dialog>;
  if (stone)
    return <Dialog title="Discoveries" wide leaf={stone}><StonePage find={stone} onTurn={setStone} onBack={() => setStone(null)} /></Dialog>;
  if (picture)
    return <Dialog title="Discoveries" wide leaf="picture"><AlbumPicture picture={picture} onBack={() => setPicture(null)} /></Dialog>;
  return (
    <Dialog title="Discoveries" wide>
      <Album onOpen={setPicture} />
      <FieldGuide onOpen={setPage} />
      <StoneShelf onOpen={setStone} />
      <h3 className="mt-7 mb-3 text-lg">Worlds</h3>
      <ul className="grid grid-cols-3 gap-x-2 gap-y-4 sm:grid-cols-5">
        {(Object.keys(TYPE_INFO) as PlanetType[]).map((t) => {
          const has = unlocked.includes(t);
          return (
            <li key={t} className="text-center">
              <TypeGlyph type={t} className={`mx-auto size-16 ${has ? '' : 'opacity-25 grayscale'}`} />
              <p className={`mt-1.5 text-sm ${has ? '' : 'text-soft'}`}>{TYPE_INFO[t].label}</p>
              {!has && <p className="text-xs text-soft">Complete {unlockedBy(t)}</p>}
            </li>
          );
        })}
      </ul>
      <div className="mt-7 grid gap-7 sm:grid-cols-2">
        <section>
          <h3 className="mb-3 text-lg">Missions</h3>
          <ul className="flex flex-col gap-2.5">
            {Object.values(MISSIONS).map((m) => (
              <li key={m.id} className="flex items-center gap-3">
                <span className={`grid size-6 place-items-center rounded-full ${completed.includes(m.id) ? 'bg-leaf text-void' : 'border border-star'}`}>{completed.includes(m.id) && <Check size={14} strokeWidth={3} />}</span>
                <span className="flex-1">{m.title}</span>
                {progress.missionId === m.id && progress.status === 'active' ? <span className="text-sm text-soft">In progress</span>
                  : isAvailable(m, completed) ? <Button className="px-3.5 text-sm" tone={completed.includes(m.id) ? 'quiet' : 'primary'} aria-label={`Play ${m.title}`} onClick={() => startMission(m.id)}>{completed.includes(m.id) ? 'Play again' : 'Play'}</Button>
                  : <span className="text-right text-sm text-soft">After {MISSIONS[m.requires!]!.title}</span>}
              </li>
            ))}
          </ul>
        </section>
        <section>
          <h3 className="mb-3 text-lg">Achievements</h3>
          <ul className="flex flex-col gap-3">
            {ACHIEVEMENTS.map((a) => {
              const has = discoveries.includes(a.id);
              return (
                <li key={a.id} className="flex gap-3">
                  <span className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-full ${has ? 'bg-star text-void' : 'border border-line'}`}>{has && <Check size={14} strokeWidth={3} />}</span>
                  <span className={has ? '' : 'text-soft'}>{a.title}<span className="block text-sm text-soft">{a.description}</span></span>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </Dialog>
  );
}

function AddPlanetDialog() {
  const unlocked = useMissions((s) => s.unlocked);
  const close = useUi((s) => s.close);
  const full = useUniverse((s) => s.planets.length >= MAX_PLANETS);
  const beltsFull = useUniverse((s) => s.belts.length >= MAX_BELTS);
  const comets = useMissions((s) => hasGift('comets', s.completed));
  const progress = useMissions((s) => s.progress);
  const noStars = useUniverse((s) => noMoreStars(s, progress));
  return (
    <Dialog title="What will you create?" wide>
      {full && <p className="mb-3 text-soft">This system has all {MAX_PLANETS} of its worlds. Remove one to make room.</p>}
      <ul className="-mx-2 grid sm:grid-cols-2">
        {(Object.keys(TYPE_INFO) as PlanetType[]).map((t) => {
          const locked = !unlocked.includes(t);
          return (
            <li key={t}>
              <button type="button" disabled={locked || full} onClick={() => { close(); createWorld(t); }}
                className="flex w-full items-center gap-4 rounded-2xl p-2 text-left transition-colors enabled:hover:bg-raised">
                <TypeGlyph type={t} className={`size-15 shrink-0 ${locked ? 'opacity-25 grayscale' : ''}`} />
                <span className={locked ? 'text-soft' : ''}>
                  <span className="block font-display text-lg leading-tight">{TYPE_INFO[t].label}</span>
                  <span className="text-sm text-soft">{locked ? `Complete ${unlockedBy(t)} to unlock.` : TYPE_INFO[t].blurb}</span>
                </span>
                {locked && <Lock size={16} className="mr-2 ml-auto shrink-0 text-soft" />}
              </button>
            </li>
          );
        })}
      </ul>
      <div className="-mx-2 mt-3 grid border-t border-line pt-3 sm:grid-cols-2">
        <button type="button" disabled={noStars !== null} onClick={() => { close(); createSun(); }}
          className="flex w-full items-center gap-4 rounded-2xl p-2 text-left transition-colors enabled:hover:bg-raised">
          <StarGlyph star={DEFAULT_STAR} className={`size-15 shrink-0 ${noStars ? 'opacity-25 grayscale' : ''}`} />
          <span className={noStars ? 'text-soft' : ''}>
            <span className="block font-display text-lg leading-tight">Another star</span>
            <span className="text-sm text-soft">
              {noStars === 'full' ? `${MAX_STARS} is the limit. Remove one to make room.` : noStars === 'story' ? 'Finish The Red Giant first, as it is the story of one star.' : 'Two or three can share a system, and circle each other.'}
            </span>
          </span>
        </button>
        <button type="button" disabled={beltsFull} onClick={() => { close(); createAsteroidBelt(); }}
          className="flex w-full items-center gap-4 rounded-2xl p-2 text-left transition-colors enabled:hover:bg-raised">
          <BeltGlyph color="#a8957f" className={`size-15 shrink-0 ${beltsFull ? 'opacity-25 grayscale' : ''}`} />
          <span className={beltsFull ? 'text-soft' : ''}>
            <span className="block font-display text-lg leading-tight">Asteroid belt</span>
            <span className="text-sm text-soft">{beltsFull ? `${MAX_BELTS} is the limit. Remove one to make room.` : 'A wide ring of tumbling rock around the star.'}</span>
          </span>
        </button>
        <button type="button" disabled={!comets} onClick={startThrowing}
          className="flex w-full items-center gap-4 rounded-2xl p-2 text-left transition-colors enabled:hover:bg-raised">
          <CometGlyph className={`size-15 shrink-0 ${comets ? '' : 'opacity-25 grayscale'}`} />
          <span className={comets ? '' : 'text-soft'}>
            <span className="block font-display text-lg leading-tight">Comet</span>
            <span className="text-sm text-soft">{comets ? 'Flick one across the sky and watch it swing round the star.' : `Complete ${giftFrom('comets')} to unlock.`}</span>
          </span>
          {!comets && <Lock size={16} className="mr-2 ml-auto shrink-0 text-soft" />}
        </button>
      </div>
    </Dialog>
  );
}

/** Something only the player can decide. Closing it is the same as saying no. */
function QuestionDialog() {
  const question = useUi((s) => s.question);
  const close = useUi((s) => s.close);
  if (!question) return null;
  const { title, body, yes, no, then } = question;
  return (
    <Dialog title={title}>
      <p className="text-soft">{body}</p>
      <div className="mt-5 flex flex-col gap-2 min-[380px]:flex-row-reverse">
        <Button tone="primary" className="flex-1" autoFocus onClick={() => { close(); then(); }}>{yes}</Button>
        <Button className="flex-1" onClick={close}>{no}</Button>
      </div>
    </Dialog>
  );
}

export function Dialogs() {
  switch (useUi((s) => s.dialog)) {
    case 'save': return <SaveDialog />;
    case 'load': return <LoadDialog />;
    case 'settings': return <SettingsDialog />;
    case 'help': return <HelpDialog />;
    case 'collection': return <CollectionDialog />;
    case 'add-planet': return <AddPlanetDialog />;
    case 'question': return <QuestionDialog />;
    case 'news': return <WhatsNew />;
    case 'home-screen': return <HomeScreen />;
    default: return null;
  }
}
