// Module-to-module services: one module offers a function, others call it by module id + name.
// Everything crossing over is copied as JSON, so modules never share live objects (and a
// future sandboxed module could use the same calls).

import type { Json } from "@companion/sdk";

const services = new Map<string, (args: Json) => unknown>();
const json = <T>(v: unknown): T => JSON.parse(JSON.stringify(v ?? null)) as T;

export function provideService(owner: string, name: string, fn: (args: Json) => unknown): () => void {
  const key = `${owner}/${name}`;
  services.set(key, fn);
  return () => {
    if (services.get(key) === fn) services.delete(key);
  };
}

/** Modules offering a service by this name (for provider lists, e.g. "things"). */
export function findService(name: string): string[] {
  return [...services.keys()].filter((k) => k.endsWith(`/${name}`)).map((k) => k.slice(0, -name.length - 1)).sort();
}

export async function callService<T>(module: string, name: string, args?: Json): Promise<T> {
  const fn = services.get(`${module}/${name}`);
  if (!fn) throw new Error(`no_service:${module}/${name}`);
  return json<T>(await fn(json(args)));
}
