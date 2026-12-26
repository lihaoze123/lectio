import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { z } from "zod";

const schema = new URL("../../../schemas/learning-path.schema.json", import.meta.url);
const structure = z.fromJSONSchema(JSON.parse(readFileSync(schema, "utf8")));

type Section = { anchor: string; teaches?: string[]; references?: string[]; standalone?: boolean };
export type LearningPath = {
  package: string;
  lectures: { id: string; title: string; teaches?: string[]; sections?: Section[] }[];
  concepts: { id: string; title: string; requires?: string[]; partOf?: string[]; related?: string[]; objectives?: string[] }[];
  questions?: { id: string; targets: string[]; scope: "standalone" | "inline" }[];
  plans?: { id: string; questions: string[] }[];
  path?: ({ concept: string } | { plan: string })[];
};
function unique(ids: string[]) {
  assert.equal(new Set(ids).size, ids.length, "重复身份");
}

export function checkIndex(input: unknown, packageId: string) {
  const data = structure.parse(input) as LearningPath;
  assert.equal(data.package, packageId, "索引与清单的教材身份不一致");
  for (const group of [data.concepts, data.lectures, data.questions ?? [], data.plans ?? []]) {
    unique(group.map(item => item.id));
  }
  unique((data.path ?? []).map(node => "concept" in node ? "c:" + node.concept : "p:" + node.plan));
  const concepts = new Map(data.concepts.map(c => [c.id, c]));
  const targets = [...concepts.keys(), ...data.concepts.flatMap(c => c.objectives ?? [])];
  unique(targets);
  for (const lecture of data.lectures) {
    const sections = lecture.sections ?? [];
    unique(sections.map(s => s.anchor));
    unique(lecture.teaches ?? []);
    for (const section of sections) unique([...section.teaches ?? [], ...section.references ?? []]);
    const ids = sections.flatMap(s => [...s.teaches ?? [], ...s.references ?? []]);
    for (const id of [...lecture.teaches ?? [], ...ids]) assert.ok(concepts.has(id), "无效讲义关联");
  }
  for (const kind of ["requires", "partOf", "related"] as const) {
    const done = new Set<string>();
    const active = new Set<string>();
    function visit(id: string) {
      const concept = concepts.get(id);
      assert.ok(concept, "无效概念关系");
      if (done.has(id)) return;
      assert.ok(!active.has(id), "关系成环");
      active.add(id);
      unique(concept[kind] ?? []);
      for (const next of concept[kind] ?? []) {
        assert.ok(concepts.has(next), "无效概念关系");
        if (kind !== "related") visit(next);
      }
      active.delete(id);
      done.add(id);
    }
    for (const id of concepts.keys()) visit(id);
  }
  const questions = new Map(data.questions?.map(q => [q.id, q]));
  for (const q of questions.values()) {
    unique(q.targets);
    for (const id of q.targets) assert.ok(targets.includes(id), "无效考察目标");
  }
  for (const plan of data.plans ?? []) {
    unique(plan.questions);
    for (const id of plan.questions) assert.equal(questions.get(id)?.scope, "standalone", "题目不能独立抽取");
  }
  for (const node of data.path ?? []) {
    if ("concept" in node) assert.ok(concepts.has(node.concept), "无效地图节点");
    else assert.ok(data.plans?.some(p => p.id === node.plan), "无效练习计划");
  }
  return data;
}
