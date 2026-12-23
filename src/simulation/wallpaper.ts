/**
 * Wallpapers: the shapes on offer, and how many pixels each one gets. A
 * wallpaper is drawn afresh for the screen it is meant for, so it stays sharp
 * there however small its frame is on this one.
 */
export type WallpaperShape = 'screen' | 'phone' | 'tablet' | 'computer';

export interface Paper {
  width: number;
  height: number;
  /** Pixels for each CSS pixel of the screen it is for, which decides how fine its lines and stars are. */
  density: number;
}

const PAPERS: Record<Exclude<WallpaperShape, 'screen'>, Paper> = {
  phone: { width: 1440, height: 3120, density: 3.3 },
  tablet: { width: 2752, height: 2064, density: 2 },
  computer: { width: 3840, height: 2160, density: 2 },
};

/** Most pixels in one wallpaper. Phones and tablets have less graphics memory to draw it with. */
const MOST = { usual: 10e6, small: 6e6 };
/** Every graphics chip can draw at least this far across. */
const LONGEST = 4096;

export interface Screen {
  width: number;
  height: number;
  pixelRatio: number;
  /** It is being held, or stands, wider than it is tall. */
  wide: boolean;
  /** A phone or tablet. */
  small: boolean;
}

export function paperFor(shape: WallpaperShape, screen: Screen): Paper {
  let paper: Paper;
  if (shape === 'screen') {
    // An iPhone reports the same size whichever way up it is.
    const long = Math.max(screen.width, screen.height);
    const short = Math.min(screen.width, screen.height);
    // A screen with few pixels gets spare ones, which smooth the edges when it shrinks the picture to fit.
    const density = Math.max(2, screen.pixelRatio);
    paper = { width: (screen.wide ? long : short) * density, height: (screen.wide ? short : long) * density, density };
  } else paper = PAPERS[shape];
  const { width, height, density } = paper;
  const share = Math.min(1, LONGEST / Math.max(width, height), Math.sqrt((screen.small ? MOST.small : MOST.usual) / (width * height)));
  return { width: Math.round(width * share), height: Math.round(height * share), density: density * share };
}

/** Space between the frame and the edges of the screen, in CSS pixels. */
export const FRAME_MARGIN = 14;

/** The largest frame of that shape that fits on the screen, as distances from its edges. */
export function frameFor({ width: w, height: h }: Pick<Paper, 'width' | 'height'>, width: number, height: number) {
  const across = Math.max(1, Math.min(width - FRAME_MARGIN * 2, ((height - FRAME_MARGIN * 2) * w) / h));
  const x = (width - across) / 2;
  const y = (height - (across * h) / w) / 2;
  return { top: y, right: x, bottom: y, left: x };
}
