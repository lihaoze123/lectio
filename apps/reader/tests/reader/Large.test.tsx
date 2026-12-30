// A whole textbook: as many lessons, points and questions as a real one has.
import { expect, test } from "nsh/test";
import { createFlow } from "../../src/flow/course";
import type { Book, Point, Quiz, Section } from "../../src/flow/outline";

function textbook(): Book {
  const quizzes: Record<string, Quiz> = {};
  const chapters = Array.from({ length: 7 }, (_, chapter) => ({
    title: "章" + chapter,
    sections: Array.from({ length: 10 }, (_, n): Section => {
      const id = `s${chapter}-${n}`;
      const practice = id + ".practice";
      const points = Array.from({ length: 3 }, (_, k): Point => ({ kind: "point", id: `${id}-p${k}`, title: "点", goal: "", aliases: "", lesson: id, part: "题" + k, practice, chapter, section: id }));
      for (let q = 0; q < 10; q++) {
        const name = `${id}/q${q}`;
        quizzes[name] = { id: name, file: practice, task: { name, under: "题" + (q % 3) } as unknown as Quiz["task"] };
      }
      const questions = [`${id}/q0`, `${id}/q1`];
      return { id, number: `${chapter}.${n}`, title: "节", chapter, steps: [...points, { kind: "drill", id: id + "/drill", title: "练习", questions, chapter, section: id }] };
    }),
  }));
  return { id: "large", title: "大课程", version: "1", chapters, sets: [], lessons: {}, quizzes };
}

test("一整本教科书，地图、练习页和做题要问的都答得快", () => {
  const book = textbook();
  const flow = createFlow({ books: [book], shelf: [book.id], starter: book.id, host: { courses: () => ({ pick: async () => undefined }) } });
  const from = Date.now();
  expect(flow.asks(flow.steps()).length).toBe(210);
  flow.passChapter(3);
  expect(flow.round()!.questions.length).toBe(30);
  for (let i = 0; i < 30; i++) {
    flow.giveUp();
    flow.advance();
    book.chapters.forEach((_, c) => flow.unsure(c));
    for (const s of flow.steps()) [flow.owed(s), flow.isDone(s), flow.next()];
    flow.due();
  }
  expect(flow.unsure(3).length).toBe(30);
  // It takes some tens of milliseconds. Looking through the whole book for each question took minutes.
  expect(Date.now() - from < 2000).toBe(true);
  console.log("大课程 " + (Date.now() - from) + " ms");
});
