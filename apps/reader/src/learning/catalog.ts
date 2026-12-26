import type { Book, Lecture } from "./content";
import { nodeKey } from "./state";

// One canonical identity per path entry, one occurrence in each lecture that
// teaches it. A chapter is never inferred from the first question in a set.
export function catalog(book: Book) {
  const entries = new Map<string, Lecture[]>();
  for (const lecture of book.lectures) {
    for (const section of lecture.sections)
      for (const key of section.teaches) {
        const group = entries.get(key) ?? [];
        if (group.at(-1) !== lecture) group.push(lecture);
        entries.set(key, group);
      }
  }
  const concepts = new Map(book.concepts.map((c) => [c.id, c]));
  const plans = new Map(book.plans.map((p) => [p.id, p]));
  const questions = new Map(book.questions.map((q) => [q.id, q]));
  const rows = book.path.map((node, i) => {
    const id = nodeKey(node);
    const plan = "plan" in node ? plans.get(node.plan) : undefined;
    const concept = "concept" in node ? concepts.get(node.concept) : undefined;
    const title = concept?.title ?? plan!.title;
    const sources = new Set(plan?.questions.map((q) => questions.get(q)?.lecture));
    const places = plan
      ? sources.size === 1
        ? book.lectures.filter((l) => sources.has(l.id))
        : []
      : (entries.get(id) ?? []);
    const lecture: Lecture | undefined = places.at(0);
    const number = lecture ? book.lectures.indexOf(lecture) + 1 : 0;
    const match = normalize([title, ...(concept?.aliases ?? []), concept?.definition ?? ""].join(" "));
    return { id, title, lecture, places, number, i, match, plan, concept };
  });
  const chapters = book.lectures.map((lecture, i) => {
    const here = rows.filter((r) => r.places.includes(lecture));
    const ordered = here.sort((a, b) => Number(b.lecture === lecture) - Number(a.lecture === lecture));
    return { lecture, i, rows: ordered.map((r) => ({ ...r, lecture, number: i + 1 })) };
  });
  // Keep author ordering within each chapter. A cross-chapter practice is a
  // destination of its own, outside the numbered index.
  const groups = chapters.filter((c) => c.rows.length).map((c) => c.rows as typeof rows);
  const runs = [...groups, ...rows.filter((r) => !r.lecture).map((r) => [r])];
  const rank = (group: typeof rows) => {
    const first = group.find((r) => r.lecture === r.places[0]);
    if (first) return first.i;
    const next = chapters
      .slice(group[0].number)
      .flatMap((c) => c.rows)
      .find((r) => r.lecture === r.places[0]);
    return (next?.i ?? rows.length) - 0.5;
  };
  runs.sort((a, b) => rank(a) - rank(b));
  return { rows, chapters, runs };
}
export type Catalog = ReturnType<typeof catalog>;
function basic(value: string) {
  return value
    .toLowerCase()
    .replace(/[Ａ-Ｚａ-ｚ０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 65248));
}
function normalize(value: string) {
  return basic(value).replace(/[\s\-·，。、？！?!()（）]/g, "");
}
// Only convert ordinals with a section unit. Words such as 二进制 and
// identifiers containing digits keep their original search semantics.
function ordinals(query: string) {
  return basic(query).replace(
    /第\s*([一二三四五六七八九十百零]+)\s*([章节])/g,
    (raw, value: string, unit: string) => {
      const parts =
        /^(?:([一二三四五六七八九])百)?(零)?(?:([一二三四五六七八九]?)十)?([一二三四五六七八九])?$/.exec(
          value,
        );
      if (!parts) return raw;
      const [, hundreds, zero, tens, ones] = parts;
      if (zero && (!hundreds || tens !== undefined || !ones)) return raw;
      if (hundreds && ((tens === undefined && ones && !zero) || tens === "")) return raw;
      const digit = (s?: string) => (s ? "零一二三四五六七八九".indexOf(s) : 0);
      return "第" + (100 * digit(hundreds) + 10 * (tens === "" ? 1 : digit(tens)) + digit(ones)) + unit;
    },
  );
}
export function sectionNumber(query: string) {
  const parsed = /^(?:第)?0*(\d+)(?:节|章)?$/.exec(normalize(ordinals(query)));
  return parsed ? Number(parsed[1]) : undefined;
}
type Row = Catalog["rows"][number] & { approximate?: boolean };
function heading(row: Row, lecture: Lecture, term: string) {
  return lecture.sections.find((s) => s.teaches.includes(row.id) && normalize(s.title).includes(term))?.title;
}
function withPlace(index: Catalog, row: Row, term: string) {
  const lecture = row.places.find(
    (l) => heading(row, l, term) || normalize(l.title).includes(term) || normalize(l.headline).includes(term),
  );
  return lecture
    ? { ...row, lecture, number: index.chapters.findIndex((c) => c.lecture === lecture) + 1 }
    : undefined;
}
export function scopedQuery(query: string) {
  const input = ordinals(query).trim();
  const number = sectionNumber(input);
  if (number !== undefined) return { number, term: "" };
  // A unit or separator is required after a name. Keep digits inside
  // identifiers like IPv6 intact, while accepting both "3 FIFO" and "FIFO 3".
  const suffix = /^(.+?)\s*(?:[:：]\s*)?(?:第\s*)?(\d+)\s*[节章]$/.exec(input);
  if (suffix) return { number: Number(suffix[2]), term: normalize(suffix[1]) };
  const bare = /^(.+?)[:：\s]+(\d+)$/.exec(input);
  if (bare) return { number: Number(bare[2]), term: normalize(bare[1]) };
  const prefix = /^(?:第\s*)?(\d+)(?:\s*[节章]|[\s:：]+)\s*[:：]?\s*(.+)$/.exec(input);
  return prefix
    ? { number: Number(prefix[1]), term: normalize(prefix[2]) }
    : { number: undefined, term: normalize(input) };
}
export function chapterMatch(index: Catalog, query: string) {
  const number = sectionNumber(query);
  const title = normalize(query);
  if (!title) return;
  const chapters = index.chapters.filter(
    (c) =>
      c.rows.length > 0 && (number === undefined ? normalize(c.lecture.title) === title : c.i + 1 === number),
  );
  if (chapters.length === 1) return chapters[0];
}
function terms(index: Catalog, query: string) {
  const parsed = scopedQuery(query);
  // Outside the range of this book, a bare number is a search term.
  if (
    parsed.number !== undefined &&
    !index.chapters[parsed.number - 1] &&
    (/^\d+(?:$|\s+[^章节])/.test(basic(query).trim()) || /[:：\s]\d+$/.test(basic(query).trim()))
  )
    return { term: normalize(query), number: undefined };
  return parsed;
}
export function explanationHint(row: Row, query: string) {
  if (!row.lecture) return "跨节练习";
  const term = scopedQuery(query).term || normalize(query);
  if (term) {
    const topic = heading(row, row.lecture, term);
    if (topic) return topic;
    if (normalize(row.lecture.headline).includes(term)) return row.lecture.headline;
    if (normalize(row.lecture.title).includes(term)) return row.lecture.title;
  }
  return row.concept?.definition ?? row.lecture.title;
}

// Title and exact text always win. For longer descriptions try overlapping
// character pairs in the definitions. This stays local, with no model or dictionary.
export function search(index: Catalog, query: string): Row[] {
  const { term, number } = terms(index, query);
  const pool = number === undefined ? index.rows : (index.chapters[number - 1]?.rows ?? []);
  if (!term) return number === undefined ? [] : pool;
  // Keep Latin identifiers intact (IPv6, 4KiB); a change of script can
  // separate a site number or an acronym from its description. No dictionary
  // is needed and a number must still refer to that exact numeric token.
  const tokenise = (value: string) =>
    basic(value)
      .replace(/([a-z0-9])([\u3400-\u9fff])/g, "$1 $2")
      .replace(/([\u3400-\u9fff])([a-z0-9])/g, "$1 $2")
      .trim()
      .split(/\s+/)
      .map(normalize)
      .filter(Boolean);
  const parts = number === undefined ? tokenise(query) : [];
  const words = parts.filter((w, i) => !(w === "第" && /^\d+$/.test(parts[i + 1] ?? "")));
  if (words.length > 1) {
    const includes = (source: string, key: string) => {
      if (/^\d+$/.test(key)) return (source.match(/\d+/g) ?? ([] as string[])).some((n) => n === key);
      return (
        source.includes(key) || (key.length > 2 && source.replace(/的/g, "").includes(key.replace(/的/g, "")))
      );
    };
    const candidates = pool
      .flatMap((row) => {
        const name = normalize(row.title);
        const rank = words.filter((w) => includes(name, w)).length;
        const rest = words.filter((w) => !includes(row.match, w));
        if (!rest.length) return [{ row, score: 20 + rank + (name === term ? 2 : 0) }];
        for (const lecture of row.places) {
          const common = [normalize(lecture.title), normalize(lecture.headline)];
          const extra = rest.filter((w) => !common.some((s) => includes(s, w)));
          if (
            extra.length &&
            !lecture.sections.some(
              (s) => s.teaches.includes(row.id) && extra.every((w) => includes(normalize(s.title), w)),
            )
          )
            continue;
          const local = {
            ...row,
            lecture,
            number: index.chapters.findIndex((c) => c.lecture === lecture) + 1,
          };
          return [{ row: local, score: rank + (extra.length ? 2 : 0) }];
        }
        return [];
      })
      .sort((a, b) => b.score - a.score);
    const specific = candidates[0]?.score >= 20;
    return candidates.filter((item) => !specific || item.score >= 20).map((item) => item.row);
  }
  const pairs = new Set<string>();
  for (let i = 1; i < term.length; i++) {
    const pair = term.slice(i - 1, i + 1);
    if (/^[\u3400-\u9fff]{2}$/.test(pair)) pairs.add(pair);
  }
  function hit(row: Row) {
    const title = normalize(row.title);
    if (title.includes(term)) return { row, score: title === term ? 5 : title.startsWith(term) ? 4 : 3 };
    const place =
      number === undefined
        ? withPlace(index, row, term)
        : withPlace(index, { ...row, places: row.lecture ? [row.lecture] : [] }, term);
    if (place)
      return {
        row: { ...row, lecture: place.lecture, number: place.number },
        score: normalize(place.lecture!.title) === term ? 4 : 2,
      };
    if (row.match.includes(term)) return { row, score: 2 };
    if (pairs.size >= 3 && !/[0-9a-z]/.test(term) && row.concept) {
      const definition = normalize(row.concept.definition);
      const count = [...pairs].filter((pair) => definition.includes(pair)).length;
      const halves = term.split("的");
      if (
        halves.length === 2 &&
        halves[1].length >= 3 &&
        !Array.from(halves[1].slice(1)).some((_, i) => definition.includes(halves[1].slice(i, i + 2)))
      )
        return { row, score: 0 };
      if (count >= 2 && count / pairs.size >= 0.35)
        return { row: { ...row, approximate: true }, score: count / pairs.size };
    }
    return { row, score: 0 };
  }
  return pool
    .map(hit)
    .filter((a) => a.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((r) => r.row);
}
