// In-process event bus. Event names are "<sender-id>:<event>"; the context
// factory adds the prefix, so a module cannot emit under another module's name.

import type { Json } from "@companion/sdk";

type Handler = (data: Json) => void;
const handlers = new Map<string, Set<Handler>>();

export function on(event: string, handler: Handler): () => void {
  let set = handlers.get(event);
  if (!set) handlers.set(event, (set = new Set()));
  set.add(handler);
  return () => set!.delete(handler);
}

export function emit(event: string, data: Json): void {
  for (const h of handlers.get(event) ?? []) {
    try {
      h(data);
    } catch (err) {
      console.error(`[bus] handler for ${event} failed`, err);
    }
  }
}
