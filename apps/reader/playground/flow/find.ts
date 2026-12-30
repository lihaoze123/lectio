// Finding something in the book at hand: by the name of a point, a section or a
// chapter, and by the words of the lessons. Nothing is guessed. What is listed
// holds what was typed, and shows where.
import { lessons } from "../compose/lessons.generated";
import type { Passage } from "../compose/manifest";
import { isPoint, sectionsOf, type Book, type Point, type Section } from "./outline";
import { tr } from "../../src/ui/words";

export type Named = { id: string; title: string; hint: string; point?: Point; section: Section };
// A stretch of a sentence, `lit` where it is what was typed.
export type Piece = { text: string; lit: boolean };
export type Said = { id: string; point: Point; section: Section; passage: Passage; pieces: Piece[] };

// Width, case and spaces do not count: ＬＲＵ is lru, and 第3章 is 第 3 章. The
// place of every letter is kept, to light up what was found.
function fold(text: string) {
  let plain = "";
  const at: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    const c = code >= 0xff01 && code <= 0xff5e ? String.fromCharCode(code - 0xfee0) : text[i];
    if (/\s/.test(c)) continue;
    plain += c.toLowerCase()[0];
    at.push(i);
  }
  return { plain, at };
}
const wordsOf = (query: string) => query.trim().split(/\s+/).map((w) => fold(w).plain).filter(Boolean);

// 3, 3.4, 第 3 章, 第三章, 第 3.4 节, Chapter 3, Section 3.4. Either way, whatever language is shown.
const numerals = "一二三四五六七八九";
function numberIn(q: string) {
  const found = /^(?:第|chapter|section)?(\d+(?:\.\d*)?|[一二三四五六七八九])(章|节)?$/.exec(q);
  if (!found) return;
  return numerals.includes(found[1]) ? (q.length > 1 ? String(numerals.indexOf(found[1]) + 1) : undefined) : found[1];
}

/** Names that hold what was typed, the closest first. */
export function named(book: Book, query: string): Named[] {
  const q = fold(query).plain;
  if (!q) return [];
  const words = wordsOf(query);
  const number = numberIn(q);
  const rank = (title: string, more = "") => {
    const name = fold(title).plain;
    if (name === q || title.toLowerCase().split(" ").includes(q)) return 0;
    if (name.startsWith(q)) return 1;
    if (name.includes(q)) return 2;
    const all = name + " " + fold(more).plain;
    return words.every((w) => all.includes(w)) ? 3 : -1;
  };
  const found: (Named & { rank: number })[] = [];
  const add = (rank: number, hit: Named) => {
    if (rank >= 0) found.push({ ...hit, rank });
  };
  book.chapters.forEach((chapter, c) => {
    const title = tr("flow.chapter", { n: c + 1, title: chapter.title });
    add(number ? (number === String(c + 1) ? 0 : -1) : rank(chapter.title) < 0 ? rank(title) : rank(chapter.title) + 0.6, {
      id: "chapter-" + c,
      title,
      hint: tr("flow.search.range", { from: chapter.sections[0].number, to: chapter.sections.at(-1)!.number }),
      section: chapter.sections[0],
    });
    for (const section of chapter.sections) {
      const where = section.number + " " + section.title;
      const own = rank(section.title);
      add(number ? (section.number.startsWith(number.includes(".") ? number : number + ".") ? 1 : -1) : own < 0 ? rank(where) : own + 0.5, {
        id: section.id,
        title: where,
        hint: title,
        section,
      });
      if (!number)
        for (const point of section.steps.filter(isPoint))
          add(rank(point.title, point.aliases), { id: point.id, title: point.title, hint: where, point, section });
    }
  });
  return found.sort((a, b) => a.rank - b.rank);
}

// What a finger or an eye takes in at once before the word that was typed.
const before = 16;
/** The sentence around the first of the words, with all of them lit. */
function around(text: string, words: string[]): Piece[] {
  const { plain, at } = fold(text);
  const lit = new Set<number>();
  for (const w of words)
    for (let i = plain.indexOf(w); i >= 0; i = plain.indexOf(w, i + w.length))
      for (let k = at[i]; k <= at[i + w.length - 1]; k++) lit.add(k);
  const first = Math.min(...lit);
  let from = Math.max(...["。", "！", "？", "；", ". ", "! ", "? ", "; "].map((c) => text.lastIndexOf(c, first - 1) + 1));
  const cut = first - from > before * 1.5;
  if (cut) from = first - before;
  while (/\s/.test(text[from])) from++;
  const pieces: Piece[] = cut ? [{ text: "…", lit: false }] : [];
  for (let i = from; i < text.length; i++) {
    const last = pieces.at(-1);
    if (last && last.lit === lit.has(i)) last.text += text[i];
    else pieces.push({ text: text[i], lit: lit.has(i) });
  }
  return pieces;
}

type Read = { point: Point; section: Section; passages: { passage: Passage; plain: string }[] };
const kept = new Map<Book, Read[]>();
function wordsIn(book: Book) {
  let all = kept.get(book);
  if (!all)
    kept.set(
      book,
      (all = sectionsOf(book).flatMap((section) =>
        section.steps
          .filter(isPoint)
          .filter((point) => point.lesson)
          .map((point) => ({
            point,
            section,
            passages: lessons[point.lesson!].manifest.text
              .filter((p) => p.under === point.part)
              .map((passage) => ({ passage, plain: fold(passage.text).plain })),
          })),
      )),
    );
  return all;
}
/** Lessons that say what was typed: for each point the first place, in the order of the book. */
export function said(book: Book, query: string, but: Named[]): Said[] {
  const q = fold(query).plain;
  if (!q) return [];
  const words = wordsOf(query);
  return wordsIn(book)
    .filter(({ point }) => !but.some((hit) => hit.point === point))
    .flatMap(({ point, section, passages }) => {
      const whole = passages.find((p) => p.plain.includes(q));
      const hit = whole ?? passages.find((p) => words.every((w) => p.plain.includes(w)));
      return hit ? [{ id: point.id, point, section, passage: hit.passage, pieces: around(hit.passage.text, whole ? [q] : words) }] : [];
    });
}
