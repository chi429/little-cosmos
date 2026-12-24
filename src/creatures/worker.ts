/** Makes bodies where nobody has to wait for them. */
import { BODIES } from './bodies';
import { furred } from './sculpt';
import type { Order } from './workshop';

addEventListener('message', ({ data: { id, kind, cell, shells } }: MessageEvent<Order & { id: number }>) => {
  const body = furred(BODIES[kind](cell), shells);
  const { parts, index } = body;
  postMessage({ id, body }, { transfer: [index.buffer, ...Object.values(parts).map((p) => p.array.buffer)] });
});
