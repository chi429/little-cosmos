/**
 * What can be seen from where the camera is, worked out once a frame. The
 * album names pictures by it, and the glint in the interface follows it.
 */
export const sighting = {
  /** Where the visitor is on screen, in CSS pixels, and how large. `ahead` is false when it is behind the camera. */
  visitor: { x: 0, y: 0, px: 0, ahead: false },
  /** Whether it is in the picture, large and bright enough to count. */
  visitorShows: false,
  /** Moon shadows on the near side of the chosen world. */
  shadows: 0,
  /** The chosen world is mostly showing its night side. */
  dark: false,
  /** One of the player's own comets is in the picture. */
  thrown: false,
  /** A shooting star has crossed the sky in the last moment. */
  meteor: false,
};

/** The button that says where a visitor is. The scene moves it. */
export const glint: { element: HTMLElement | null } = { element: null };
