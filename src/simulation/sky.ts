/** The night sky behind everything: its colours, and the cloud an old star may have left in it. */
export type SkyTint = 'midnight' | 'rose' | 'emerald' | 'sunset' | 'violet' | 'moonlight';

export interface NightSky {
  tint: SkyTint;
  /** A star here has breathed out its outer layers, and they are still glowing. */
  cloud: boolean;
}

type Rgb = readonly [number, number, number];

/** `main` colours the faint band across the sky, and `accent` its brightest places. Midnight is the sky as it was made. */
export const SKY_TINTS: Record<SkyTint, { label: string; main: Rgb; accent: Rgb }> = {
  midnight: { label: 'Midnight', main: [0.2, 0.44, 1], accent: [1, 0.5, 0.46] },
  rose: { label: 'Rose', main: [0.78, 0.2, 0.5], accent: [1, 0.62, 0.42] },
  emerald: { label: 'Emerald', main: [0.06, 0.66, 0.5], accent: [0.72, 0.86, 0.3] },
  sunset: { label: 'Sunset', main: [0.78, 0.3, 0.12], accent: [1, 0.66, 0.24] },
  violet: { label: 'Violet', main: [0.4, 0.2, 1], accent: [1, 0.34, 0.8] },
  moonlight: { label: 'Moonlight', main: [0.5, 0.58, 0.7], accent: [0.86, 0.82, 0.76] },
};
export const PLAIN_SKY: NightSky = { tint: 'midnight', cloud: false };
