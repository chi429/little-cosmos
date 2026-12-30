import { BookOpen, Camera, CircleHelp, Download, FolderOpen, Maximize, Menu, Minimize, Music, Newspaper, Settings, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { playMusic } from '../../app/actions';
import { sound } from '../../audio/engine';
import { useFullScreen } from '../../hooks/useFullScreen';
import { useSettings } from '../../store/settingsStore';
import { useUi, type Dialog } from '../../store/uiStore';
import { useUniverse } from '../../store/universeStore';
import type { GameMode } from '../../types/planet';
import { IconButton } from '../ui/Button';
import { SizesButton } from './SimulationControls';

export function Logo({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="16" cy="16" r="5.4" className="fill-star" />
      <ellipse cx="16" cy="16" rx="14" ry="5" fill="none" stroke="currentColor" strokeWidth="1.2" transform="rotate(-24 16 16)" />
      <circle cx="28.1" cy="10.6" r="2.1" className="fill-leaf" />
    </svg>
  );
}

function UniverseName({ className = '' }: { className?: string }) {
  const name = useUniverse((s) => s.name);
  const setName = useUniverse((s) => s.setName);
  const [draft, setDraft] = useState(name);
  useEffect(() => setDraft(name), [name]);
  return (
    <input
      aria-label="Universe name"
      value={draft}
      maxLength={40}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => (draft.trim() ? setName(draft.trim()) : setDraft(name))}
      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
      className={`min-w-0 rounded-md border border-transparent bg-transparent text-ellipsis hover:border-line focus:border-star focus:outline-none ${className}`}
    />
  );
}

export function ModeSwitch({ className = '' }: { className?: string }) {
  const mode = useUniverse((s) => s.mode);
  const setMode = useUniverse((s) => s.setMode);
  const options: [GameMode, string][] = [['free', 'Free Play'], ['discovery', 'Discovery']];
  return (
    <div role="radiogroup" aria-label="Game mode" className={`flex rounded-xl bg-ink p-0.5 ring-1 ring-line ${className}`}>
      {options.map(([value, label]) => (
        <button key={value} type="button" role="radio" aria-checked={mode === value} onClick={() => setMode(value)}
          className={`min-h-11 flex-1 rounded-[10px] px-4 whitespace-nowrap transition-colors ${mode === value ? 'bg-paper font-medium text-void' : 'text-soft hover:text-paper'}`}>
          {label}
        </button>
      ))}
    </div>
  );
}

const MENU: { dialog: Dialog; label: string; Icon: typeof Menu }[] = [
  { dialog: 'collection', label: 'Discoveries', Icon: BookOpen },
  { dialog: 'save', label: 'Save', Icon: Download },
  { dialog: 'load', label: 'Load', Icon: FolderOpen },
  { dialog: 'settings', label: 'Settings', Icon: Settings },
  { dialog: 'help', label: 'Help', Icon: CircleHelp },
  { dialog: 'news', label: 'What’s new', Icon: Newspaper },
];

export function SoundButton() {
  const soundOn = useSettings((s) => s.soundOn);
  const set = useSettings((s) => s.set);
  return (
    <IconButton label={soundOn ? 'Mute sound' : 'Turn sound on'} onClick={() => { set({ soundOn: !soundOn }); if (!soundOn) sound.unlock(); }}>
      {soundOn ? <Volume2 size={19} /> : <VolumeX size={19} />}
    </IconButton>
  );
}

export function FullScreenButton() {
  const { on, toggle } = useFullScreen();
  return <IconButton label={on ? 'Leave full screen' : 'Full screen'} onClick={toggle}>{on ? <Minimize size={19} /> : <Maximize size={19} />}</IconButton>;
}

export function MusicButton() {
  const music = useSettings((s) => s.music);
  return <IconButton label="Music of the orbits" pressed={music} onClick={() => playMusic()}><Music size={18} /></IconButton>;
}

export function TopBar() {
  const open = useUi((s) => s.open);
  return (
    <header className="pointer-events-none absolute inset-x-0 top-0 grid grid-cols-[1fr_auto_1fr] items-center gap-6 px-5 pt-[max(16px,env(safe-area-inset-top))] pb-4">
      <div className="pointer-events-auto flex min-w-0 items-center gap-3">
        <Logo />
        <div className="min-w-0">
          <h1 className="pl-1 text-[22px] leading-none">Little Cosmos</h1>
          <UniverseName className="mt-0.5 h-7 w-56 px-1 text-sm text-soft focus:text-paper" />
        </div>
      </div>
      <ModeSwitch className="pointer-events-auto" />
      <div className="pointer-events-auto flex justify-end gap-0.5">
        {MENU.map(({ dialog, label, Icon }) => (
          <button key={label} type="button" onClick={() => open(dialog)} aria-label={label} title={label}
            className="flex h-11 min-w-11 items-center justify-center gap-2 rounded-xl px-2.5 hover:bg-raised">
            <Icon size={18} />{/* The last one has no room for its name on a laptop. */}
            <span className={`hidden whitespace-nowrap ${dialog === 'news' ? 'min-[1600px]:inline' : 'min-[1280px]:inline'}`}>{label}</span>
          </button>
        ))}
        <MusicButton />
        <SoundButton />
      </div>
    </header>
  );
}

export function MobileTopBar({ menuSide = 'right', hideName, ruler }: { menuSide?: 'left' | 'right'; hideName?: boolean; ruler?: boolean }) {
  const open = useUi((s) => s.open);
  const [menu, setMenu] = useState(false);
  const full = useFullScreen();
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menu) return;
    const away = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setMenu(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(false); };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc); };
  }, [menu]);
  return (
    <header className="flex items-center gap-2">
      <Logo size={30} />
      <div className="min-w-0 flex-1">
        <h1 className="sr-only">Little Cosmos</h1>
        {!hideName && <UniverseName className="h-11 w-full px-1 font-display text-lg" />}
      </div>
      {ruler && <SizesButton className="bg-ink ring-1 ring-line" />}
      <IconButton label="Take a picture" className="bg-ink ring-1 ring-line" onClick={() => useUi.getState().setPhoto(true)}><Camera size={20} /></IconButton>
      <div ref={root} className="pointer-events-auto relative">
        <IconButton label="Menu" aria-expanded={menu} aria-haspopup="menu" className="bg-ink ring-1 ring-line" onClick={() => setMenu(!menu)}><Menu size={20} /></IconButton>
        {menu && (
          <div className={`panel settle absolute top-13 ${menuSide === 'right' ? 'right-0' : 'left-0'} z-40 max-h-[calc(100dvh-80px-env(safe-area-inset-top)-env(safe-area-inset-bottom))] w-64 overflow-y-auto p-2`}>
            <ModeSwitch className="mb-2" />
            {full.offered && (
              <button type="button" onClick={() => { setMenu(false); full.toggle(); }} className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 hover:bg-raised">
                {full.on ? <Minimize size={18} className="text-soft" /> : <Maximize size={18} className="text-soft" />}{full.on ? 'Leave full screen' : 'Full screen'}
              </button>
            )}
            {MENU.map(({ dialog, label, Icon }) => (
              <button key={label} type="button" onClick={() => { setMenu(false); open(dialog); }} className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 hover:bg-raised">
                <Icon size={18} className="text-soft" />{label}
              </button>
            ))}
            <div className="grid grid-cols-2 border-t border-line pt-1">
              <span className="flex items-center gap-1"><MusicButton /><span className="text-soft">Music</span></span>
              <span className="flex items-center gap-1"><SoundButton /><span className="text-soft">Sound</span></span>
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
