import type { Book, Composite, TraceBlock, TracePort } from "./content";
import { simulate, type Trace } from "./trace";

// Only the two verified ports are writable. A peer can share the cursor
// with one group and the capacity with another. Never follow object paths.
export function roots(items: TraceBlock[], field: TracePort) {
  const byId = new Map(items.map((item) => [item.id, item]));
  const resolved = new Map<string, string>();
  for (const item of items) {
    let node = item;
    const path = new Set<string>();
    while (!resolved.has(node.id)) {
      if (path.has(node.id)) throw Error("推演绑定形成循环");
      path.add(node.id);
      const port = node.bind?.[field];
      if (!port) break;
      const peer = byId.get(port.trace);
      if (
        !peer ||
        port.field !== field ||
        (field === "step" ? node.sequence.length !== peer.sequence.length : node.frames !== peer.frames)
      )
        throw Error("推演绑定无效");
      node = peer;
    }
    const root = resolved.get(node.id) ?? node.id;
    for (const id of path) resolved.set(id, root);
  }
  return resolved;
}

// Missing entries are initial values. A half-written, conflicting group must
// never be restored by choosing whichever copy happened to render last.
export function coherentTraces(book: Book, saved: Record<string, Trace>) {
  for (const lecture of book.lectures) {
    const items = lecture.sections.flatMap((s) => s.blocks).filter((b) => b.kind === "trace");
    const byId = new Map(items.map((item) => [item.id, item]));
    const value = (item: TraceBlock, field: TracePort) =>
      saved[lecture.id + ":" + item.id]?.[field] ?? (field === "step" ? 0 : item.frames);
    for (const item of items) {
      if (!item.bind) continue;
      for (const field of ["step", "frames"] as const) {
        const port = item.bind[field];
        if (!port) continue;
        const peer = byId.get(port.trace);
        if (!peer || value(item, field) !== value(peer, field)) return false;
      }
    }
  }
  return true;
}

// Only a disposable author preview may discard invalidated positions. When
// a trace is edited, reset just the ports it shares. An independent group
// keeps its own experiment, even if it uses the same page sequence.
export function reconcilePreviewTraces(book: Book, saved: Record<string, Trace>) {
  if (coherentTraces(book, saved)) return;
  for (const lecture of book.lectures) {
    const items = lecture.sections.flatMap((s) => s.blocks).filter((b) => b.kind === "trace");
    const key = (item: TraceBlock) => lecture.id + ":" + item.id;
    for (const field of ["step", "frames"] as const) {
      const owners = roots(items, field);
      const reset = new Set(items.filter((b) => !saved[key(b)]).map((b) => owners.get(b.id)));
      for (const b of items) {
        const row = saved[key(b)];
        if (!row || !reset.has(owners.get(b.id))) continue;
        saved[key(b)] = { ...row, [field]: field === "step" ? 0 : b.frames };
      }
    }
  }
}

// Compute the exact immutable condition on entry and again when checking
// stored evidence. Never trust a queue, next page or answer supplied by a save.
export function captureQuestion(book: Book, q: Composite, frames: 3 | 4): Composite | undefined {
  const spec = q.capture;
  const part = q.parts[0];
  if (
    !spec ||
    spec.kind !== "fifo-victim-v1" ||
    !Number.isSafeInteger(spec.at) ||
    spec.at < 1 ||
    (frames !== 3 && frames !== 4) ||
    q.scope !== "inline" ||
    q.parts.length !== 1 ||
    part.kind !== "number"
  )
    return;
  const source = book.lectures
    .find((l) => l.id === q.lecture)
    ?.sections.flatMap((s) => s.blocks)
    .find((b) => b.kind === "trace" && b.id === spec.trace);
  if (source?.kind !== "trace" || spec.at >= source.sequence.length) return;
  const model = simulate(source.sequence, frames);
  const next = source.sequence[spec.at];
  const queue = [...(frames === 3 ? model.three : model.four)[spec.at].queue];
  if (queue.length !== frames || queue.includes(next)) return;
  return { ...q, captured: { frames, queue, next }, parts: [{ ...part, answer: String(queue[0]) }] };
}
