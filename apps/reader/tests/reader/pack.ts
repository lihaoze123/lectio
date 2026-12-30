// A .lectio put together from the lessons of the Playground, as a test cannot read a file.
// The real ones are made by crates/book. This one is stored without compression.
import { lessons } from "../../playground/compose/lessons.generated";

const table = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n;
});
const crc = (bytes: Uint8Array) => ~bytes.reduce((c, b) => table[(c ^ b) & 255] ^ (c >>> 8), -1) >>> 0;

export function zip(files: Record<string, string>) {
  const text = new TextEncoder();
  const out: number[] = [];
  const list: number[] = [];
  const put = (to: number[], size: 2 | 4, ...values: number[]) => values.forEach((v) => { for (let i = 0; i < size; i++) to.push((v >>> (8 * i)) & 255); });
  for (const [name, content] of Object.entries(files)) {
    const [id, bytes] = [text.encode(name), text.encode(content)];
    const about = (to: number[]) => {
      put(to, 2, 20, 0, 0, 0, 33);
      put(to, 4, crc(bytes), bytes.length, bytes.length);
      put(to, 2, id.length, 0);
    };
    const at = out.length;
    put(out, 4, 0x04034b50);
    about(out);
    out.push(...id);
    for (const b of bytes) out.push(b);
    put(list, 4, 0x02014b50);
    put(list, 2, 20);
    about(list);
    put(list, 2, 0, 0, 0);
    put(list, 4, 0, at);
    list.push(...id);
  }
  const n = Object.keys(files).length;
  const at = out.length;
  for (const b of list) out.push(b);
  put(out, 4, 0x06054b50);
  put(out, 2, 0, 0, n, n);
  put(out, 4, list.length, at);
  put(out, 2, 0);
  return Uint8Array.from(out);
}

type About = { id?: string; title?: string; version?: string };
/** A course of these lessons, one to a section, with the first two questions of each at its end. */
export function course(names: string[], about: About = {}, programs: Record<string, string> = {}) {
  const files: Record<string, string> = {};
  const entries = names.map((id, i) => {
    const { program, manifest } = lessons[id];
    const { sdk: _, title = id, pictures: __, ...rest } = manifest;
    const practice = lessons[id + ".practice"];
    files[`lessons/${id}.js`] = programs[id] ?? program;
    files[`handout/${id}.json`] = "[]";
    if (practice) files[`practice/${id}.js`] = practice.program;
    const asked = practice?.manifest.questions.map((q) => q.name) ?? [];
    return {
      number: "1." + (i + 1),
      id,
      title,
      name: title,
      headed: true,
      ...rest,
      ...(practice && { practice: { questions: practice.manifest.questions, formulas: practice.manifest.formulas } }),
      drill: asked.slice(0, 2),
      asked,
    };
  });
  files["manifest.json"] = JSON.stringify({ format: "lectio-1", sdk: "0.1", id: "test.course", title: "测试课程", version: "1.0.0", authors: ["Lectio"], source: false, ...about });
  files["outline.json"] = JSON.stringify({
    chapters: [{ title: "第一章", lessons: entries.map(({ asked: _, ...e }) => e) }],
    sets: [{ id: "test", title: "测验", questions: entries.flatMap((e) => e.asked.slice(0, 2).map((q) => e.id + "/" + q)) }],
  });
  return zip(files);
}
