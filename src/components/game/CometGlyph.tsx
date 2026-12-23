import { useId } from 'react';

/** A comet with its two tails, for the interface. */
export function CometGlyph({ className = '' }: { className?: string }) {
  const id = useId();
  return (
    <svg viewBox="0 0 60 60" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}g`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#5f95ff" stopOpacity="0" /><stop offset="1" stopColor="#8fbdea" /></linearGradient>
        <linearGradient id={`${id}d`} x1="0.2" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#f3ead7" stopOpacity="0" /><stop offset="1" stopColor="#f2dcb4" /></linearGradient>
        <radialGradient id={`${id}h`}><stop offset="0" stopColor="#fff" /><stop offset="0.3" stopColor="#e6f6ff" /><stop offset="1" stopColor="#8fd6d0" stopOpacity="0" /></radialGradient>
      </defs>
      <path d="M45 42 C36 26 24 14 24 3 C35 12 47 26 48 41Z" fill={`url(#${id}d)`} opacity="0.75" />
      <path d="M43 46 4 8 46 42Z" fill={`url(#${id}g)`} />
      <circle cx="45.5" cy="44.5" r="9" fill={`url(#${id}h)`} />
    </svg>
  );
}
