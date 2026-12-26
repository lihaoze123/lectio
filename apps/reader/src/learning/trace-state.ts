import { effect, signal, untracked, type Signal } from "nsh";
import { fifoCursor, fifoModel } from "../ui/design/fifo";
import { roots } from "./bindings";
import type { Lecture, TraceBlock } from "./content";
import type { Session, Trace } from "./state";
import { simulate } from "./trace";

export type TraceModel = ReturnType<typeof fifoModel>;

function members(items: TraceBlock[], owners: Map<string, string>) {
  const groups = new Map<string, number[]>();
  let n = 0;
  for (const item of items) {
    const id = owners.get(item.id)!;
    const group = groups.get(id) ?? [];
    group.push(++n);
    groups.set(id, group);
  }
  return (id: string) => groups.get(owners.get(id)!)!;
}

export function lectureTraces(s: Session, lecture: Lecture) {
  const blocks = lecture.sections.flatMap((section) => section.blocks);
  const items = blocks.filter((b) => b.kind === "trace");
  const paired = new Set(blocks.flatMap((b) => (b.kind === "steps" ? [b.trace] : [])));
  const models = new Map<string, TraceModel>();
  const labels = new Map<string, string>();
  const cursors = new Map<string, ReturnType<typeof fifoCursor>>();
  const capacities = new Map<string, Signal<3 | 4>>();
  const steps = roots(items, "step");
  const frames = roots(items, "frames");
  const hasBinding =
    items.some((item) => item.bind) || s.book().questions.some((q) => q.lecture === lecture.id && q.capture);
  const stepGroup = members(items, steps);
  const frameGroup = members(items, frames);
  const progress = s.progress();
  const key = (id: string) => lecture.id + ":" + id;

  for (const [index, item] of items.entries()) {
    const id = item.id;
    const saved = progress.traces?.[key(id)];
    const stepRoot = steps.get(id)!;
    const frameRoot = frames.get(id)!;
    const cursor = cursors.get(stepRoot) ?? fifoCursor(saved?.step ?? 0, stepGroup(id).length > 1);
    const capacity = capacities.get(frameRoot) ?? signal<3 | 4>(saved?.frames ?? item.frames);
    cursors.set(stepRoot, cursor);
    capacities.set(frameRoot, capacity);
    const model = fifoModel(simulate(item.sequence, item.frames), 0, cursor, capacity);
    model.comparing.set(saved?.compare ?? paired.has(id));
    models.set(id, model);
    if (hasBinding) {
      const peers = (group: number[]) => {
        if (group.length > 4) return "另 " + (group.length - 1) + " 组";
        return "第 " + group.filter((n) => n !== index + 1).join("、") + " 组";
      };
      const descriptions = [];
      if (stepGroup(id).length > 1) descriptions.push("与" + peers(stepGroup(id)) + "同步步数");
      if (frameGroup(id).length > 1) {
        const group = peers(frameGroup(id));
        if (descriptions.length && stepGroup(id).length <= 4 && group === peers(stepGroup(id)))
          descriptions[0] += "和页框数";
        else descriptions.push("与" + group + "同步页框数");
      }
      labels.set(id, "第 " + (index + 1) + " 组　" + (descriptions.join("，") || "独立推演"));
    }
  }
  if (s.legacy && blocks.some((v) => v.kind === "fifo")) {
    const model = fifoModel(s.legacy.trace);
    if (progress.trace) {
      model.capacity.set(progress.trace.frames);
      model.seek(progress.trace.step);
      model.comparing.set(progress.trace.compare);
    }
    models.set("", model);
  }
  // One write per change, including chains and simultaneous presets. A drag
  // must not leak an uncommitted position via any of its other subscribers.
  effect(() => {
    const prior = untracked(() => s.progress());
    const updates: Record<string, Trace> = {};
    let legacy: Trace | undefined;
    for (const [id, model] of models) {
      const old = id ? prior.traces?.[key(id)] : prior.trace;
      const step = model.scrubbing() ? (old?.step ?? 0) : model.step();
      const frames = model.capacity();
      const compare = model.comparing();
      if (old && step === old.step && frames === old.frames && compare === old.compare) continue;
      if (!old && step === 0 && frames === model.trace.frames && compare === paired.has(id)) continue;
      if (id) updates[key(id)] = { frames, step, compare };
      else legacy = { frames, step, compare };
    }
    untracked(() => {
      if (legacy) s.update({}, { trace: legacy });
      if (Object.keys(updates).length) s.update({}, { traces: { ...prior.traces, ...updates } });
    });
  });
  return { models, labels, number: (id: string) => items.findIndex((item) => item.id === id) + 1 };
}
