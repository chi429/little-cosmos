/**
 * Where bodies come from. Each takes a good part of a second to sculpt, and
 * several on a phone, so they are made in the background, one after another.
 */
import * as THREE from 'three';
import type { Creature } from '../types/planet';
import type { Body } from './sculpt';

export interface Order {
  kind: Creature;
  /** How finely it is sculpted. */
  cell: number;
  /** Layers of fur, or none. */
  shells: number;
}

let next = 1;
let worker: Worker | null | undefined;
const waiting = new Map<number, (body: Body) => void>();
/** Without a background to work in, it has to be done here after all. */
const byHand = async ({ kind, cell, shells }: Order): Promise<Body> => {
  const [{ BODIES }, { furred }] = await Promise.all([import('./bodies'), import('./sculpt')]);
  await new Promise((resolve) => setTimeout(resolve, 60));
  return furred(BODIES[kind](cell), shells);
};

function hire() {
  if (worker !== undefined) return worker;
  try {
    worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data: { id, body } }: MessageEvent<{ id: number; body: Body }>) => {
      waiting.get(id)?.(body);
      waiting.delete(id);
    };
  } catch {
    worker = null;
  }
  return worker;
}

const orders = new Map<number, Order>();
function make(order: Order): Promise<Body> {
  const w = hire();
  if (!w) return byHand(order);
  return new Promise((resolve) => {
    const id = next++;
    orders.set(id, order);
    waiting.set(id, (body) => { orders.delete(id); resolve(body); });
    w.onerror = () => {
      worker = null;
      for (const [left, o] of orders) void byHand(o).then((body) => { waiting.get(left)?.(body); waiting.delete(left); });
    };
    w.postMessage({ id, ...order });
  });
}

const finished = new Map<string, Promise<THREE.BufferGeometry>>();
/** A body to draw. Asking again for the same one gives the same one. */
export function bodyFor(order: Order): Promise<THREE.BufferGeometry> {
  const key = [order.kind, order.cell, order.shells].join();
  let made = finished.get(key);
  if (!made) {
    made = make(order).then(({ parts, index, eye }) => {
      const g = new THREE.BufferGeometry();
      for (const [name, { array, size }] of Object.entries(parts)) g.setAttribute(name, new THREE.BufferAttribute(array, size));
      g.setIndex(new THREE.BufferAttribute(index, 1));
      g.userData.eye = eye;
      return g;
    });
    finished.set(key, made);
  }
  return made;
}
