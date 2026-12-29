// What can be done with parts. It runs in the app, never in the lesson, which is
// told only whether a question was solved. A behaviour remembers which part was touched and
// judges it. It works on ids alone and never asks what the content is.
import { Image, View, signal, type InputRef, type JSX } from "nsh";
import { Input } from "nsh/base";
import { hit, ink, t, tint, tool } from "../../src/ui/design/theme";
import { WordBoard } from "../primitives/assemble";
import { scaled, type Verdict } from "../primitives/kit";
import { LinkBoard } from "../primitives/link";
import { OrderBoard } from "../primitives/order";
import { SortBoard } from "../primitives/sorter";
import check from "../../src/ui/icons/check.svg";
import cross from "../../src/ui/icons/close.svg";
import { astray, empty, filled, firstWay, fits, passed, slip, type Given } from "./judge";
import type { Link, Look } from "./link";
import type { Question } from "./manifest";

export type Run = {
  label: string;
  link: Link;
  status: () => string;
  ready: () => boolean;
  dirty: () => boolean;
  checked: () => boolean;
  passed: () => boolean;
  clear: () => void;
  check: () => void;
  retry: () => void;
  labels?: readonly [string, string];
  icons?: readonly ["next", "reset"];
  // Options said in words. The content above them is only looked at.
  choice?: { options: readonly string[]; value: () => number | null; pick: (i: number) => void; correct: () => number | undefined };
  // Things to move. They need to know how much room there is.
  board?: (width: () => number) => JSX.Element;
  // One step after another. The lesson draws how things stand after `moves`.
  walk?: { moves: () => readonly string[]; said: () => string; back?: () => void };
  // Words of one's own.
  draft?: { text: () => string; set: (text: string) => void };
};
/** Where an answer is kept. A lesson keeps its own, a round of questions keeps it with the round. */
export type Held = {
  given: () => Given;
  set: (given: Given) => void;
  checked: () => boolean;
  check: (yes: boolean) => void;
  // There is no second try, so the right answer is shown beside a wrong one.
  final?: boolean;
  // Handed in as it was: what was left empty stays empty, and is not called wrong.
  asLeft?: boolean;
};
/** `first`: handed in already, to look at how it is judged. */
export const hold = (first?: Given): Held => {
  const given = signal<Given>(first ?? []);
  const checked = signal(!!first);
  return { given, set: given.set, checked, check: checked.set };
};
export type Behaviour = (task: Question, parts: () => readonly string[], id: string, held?: Held) => Run;

function choosing(one: boolean): Behaviour {
  return (task, parts, _, held = hold()) => {
    const among = () => task.among ?? parts();
    const answer = task.answer ?? [];
    const { given: chosen, checked, final } = held;
    const right = () => passed(task, chosen());
    const has = (id: string) => chosen().includes(id);
    const { options } = task;
    return {
      label: task.label,
      link: options
        ? { look: () => "plain" }
        : {
            takes: (id) => among().includes(id),
            locked: checked,
            press: (id) => held.set(has(id) ? chosen().filter((x) => x !== id) : one ? [id] : [...chosen(), id]),
            look: (id): Look => {
              if (!checked()) return !has(id) ? "plain" : one ? "picked" : "marked";
              if (has(id)) return answer.includes(id) ? "right" : "wrong";
              if (!answer.includes(id)) return "plain";
              // A single choice shows only its own verdict, so a second try is still a try.
              if (final && (one || !chosen().length)) return "right";
              return one ? "plain" : "missed";
            },
          },
      choice: options && {
        options: options.map((o) => o.text),
        value: () => (chosen().length ? options.findIndex((o) => o.id === chosen()[0]) : null),
        pick: (i) => held.set([options[i].id]),
        correct: () => (!checked() ? undefined : final || right() ? options.findIndex((o) => o.id === answer[0]) : -1),
      },
      status: () => {
        if (!checked()) return one ? (chosen().length ? "" : options ? "选一项" : "点一处") : chosen().length ? "已标 " + chosen().length + " 处" : "点一下标上，再点一下去掉";
        // Several wrong at once: speak about the one touched first.
        return (right() ? task.right : (slip(task, chosen()) ?? task.wrong)) ?? (right() ? "对。" : "不对，再想想。");
      },
      ready: () => filled(task, chosen()),
      dirty: () => !one && chosen().length > 0,
      checked,
      passed: () => checked() && right(),
      clear: () => held.set([]),
      check: () => held.check(true),
      retry: () => held.check(false),
    };
  };
}

const fill: Behaviour = (task, _, id, held = hold()) => {
  const blanks = task.blanks ?? [];
  const { given, checked } = held;
  const typed = (i: number) => given()[i] ?? "";
  // Asked for without a try: the answers stand in the blanks.
  const shown = () => !!held.final && !held.asLeft && checked() && empty(given());
  const value = (i: number) => (shown() ? blanks[i].answer : typed(i));
  const put = (at: number, text: string) => held.set(blanks.map((_, i) => (i === at ? text : typed(i))));
  const refs: InputRef[] = [];
  const focused = signal(-1);
  const ok = (i: number) => fits(value(i), blanks[i].answer);
  const right = () => blanks.filter((_, i) => ok(i)).length;
  const judged = () => checked() && !(held.asLeft && empty(given()));
  const all = () => checked() && right() === blanks.length;
  return {
    label: task.label,
    link: {
      // The verdict lies on the blank itself. The words around it were given.
      look: () => "plain",
      blank: (part) => {
        const i = blanks.findIndex((b) => b.part === part);
        if (i < 0) return undefined;
        const size = blanks[i].answer.length;
        const wide = Math.max(t.space[48], size * 10 + t.space[48]);
        return {
          width: wide,
          node: (whole) => (
            <View>
            <Input
              ref={(node) => {
                refs[i] = node;
              }}
              testID={id + "-blank-" + i}
              accessibilityLabel={"第 " + (i + 1) + " 处空" + (judged() ? (ok(i) ? "，正确" : "，不对") : "")}
              value={value(i)}
              onChange={(e) => put(i, e.value)}
              readonly={checked()}
              keyboardType={/^\d+$/.test(blanks[i].answer) ? "number-pad" : "default"}
              autoCapitalize="none"
              autoCorrect={false}
              maxLength={size + 6}
              onFocus={() => focused.set(i)}
              onBlur={() => {
                if (focused() === i) focused.set(-1);
              }}
              onSubmit={() => {
                const next = blanks.findIndex((_, i) => !value(i).trim());
                if (next >= 0) refs[next]?.focus();
                else held.check(true);
              }}
              style={{
                ...(whole ? tool.prompt : blanks[i].code ? t.type.code : tool.content),
                width: scaled(whole ? Math.max(t.space[48], size * 12 + t.space[24]) : wide),
                height: scaled(whole ? t.space[48] : hit(t.space[32])),
                paddingHorizontal: t.space[4],
                textAlign: "center",
                fontVariant: "tabular-nums",
                color: ink("title"),
                backgroundColor: judged() && ok(i) ? ink("correctSurface") : tint("tile"),
                borderRadius: whole ? t.radius.control : t.radius.small,
                borderCurve: "continuous",
                boxShadow:
                  "inset 0 0 0 " +
                  (focused() === i ? t.component.focus.width : t.optical.step) +
                  "px " +
                  (judged() ? ink(ok(i) ? "success" : "error") : focused() === i ? ink("action") : tint("divider")),
              }}
            />
              <If when={judged()}>
                <View
                  accessible={false}
                  class="absolute justify-center"
                  style={{ ...(whole ? { top: t.optical.limit, right: t.optical.limit } : { top: 0, bottom: 0, right: t.space[4] }), pointerEvents: "none" }}
                >
                  <Image
                    src={ok(i) ? check : cross}
                    accessible={false}
                    style={{
                      width: t.component.icon.inline,
                      height: t.component.icon.inline,
                      tintColor: ink(ok(i) ? "success" : "error"),
                    }}
                  />
                </View>
              </If>
            </View>
          ),
        };
      },
    },
    status: () =>
      checked()
        ? all()
          ? (task.right ?? "全对。")
          : (blanks.length > 1 ? "对了 " + right() + " 处，共 " + blanks.length + " 处。" : "") + (slip(task, given()) ?? task.wrong ?? (blanks.length > 1 ? "" : "不对，再想想。"))
        : "填好后按回车",
    ready: () => filled(task, given()),
    dirty: () => given().some((x) => x !== ""),
    checked,
    passed: all,
    clear: () => held.set([]),
    check: () => held.check(true),
    retry: () => held.check(false),
  };
};

// Nothing is judged. A part opens when it is pressed, or in order by the button.
const reveal: Behaviour = (task) => {
  const hidden = task.among ?? [];
  const open = signal<readonly string[]>([]);
  const all = () => open().length === hidden.length;
  const show = (part: string) => {
    if (!open().includes(part)) open.set([...open(), part]);
  };
  return {
    label: task.label,
    link: {
      takes: (part) => hidden.includes(part),
      locked: all,
      press: show,
      look: (part) => (hidden.includes(part) && !open().includes(part) ? "covered" : "plain"),
    },
    status: () => (all() ? (task.right ?? "") : open().length ? "还遮着 " + (hidden.length - open().length) + " 处" : "先自己想，再揭开"),
    ready: () => true,
    dirty: () => false,
    checked: all,
    passed: () => false,
    clear: () => open.set([]),
    check: () => show(hidden.find((part) => !open().includes(part))!),
    retry: () => open.set([]),
    labels: ["揭开下一处", "重新遮上"],
    icons: ["next", "reset"],
  };
};

// Written first, compared after. Nobody grades it but the reader.
const write: Behaviour = (task, _, __, held = hold()) => {
  const { given, checked } = held;
  return {
    label: task.label,
    link: { look: () => "plain" },
    draft: { text: () => given()[0] ?? "", set: (text) => held.set([text]) },
    status: () => (checked() ? "参考说法：" + task.right : "写给自己看，不算对错"),
    ready: () => filled(task, given()),
    dirty: () => given().some((x) => x !== ""),
    checked,
    passed: () => false,
    clear: () => held.set([]),
    check: () => held.check(true),
    retry: () => held.check(false),
    labels: ["对照一下", "接着改"],
  };
};

// Slips to move about. What is kept is where each one went, by its number.
const moving: Behaviour = (task, _, id, held = hold()) => {
  const { use, pieces = [], places = [], answer = [] } = task;
  const { checked } = held;
  const [picked, other] = [signal<number | null>(null), signal<number | null>(null)];
  // Asked for without a try: the answer lies there.
  const shown = () => !!held.final && !held.asLeft && checked() && empty(held.given());
  const now = () => (shown() ? answer : held.given());
  const judged = () => checked() && !(held.asLeft && empty(held.given()));
  const right = () => passed(task, now());
  const line = () => now().map(Number);
  const order = () => (now().length ? line() : pieces.map((_, i) => i));
  const spots = () => pieces.map((_, i) => (now()[i] ? Number(now()[i]) : null));
  const ok = (i: number) => (use === "order" ? answer[order().indexOf(i)] === String(i) : (now()[i] ?? "") === answer[i]);
  const verdict = (i: number): Verdict => (judged() ? (ok(i) ? "right" : "wrong") : undefined);
  const set = (next: readonly (number | null)[]) => {
    const texts = next.map((n) => (n === null ? "" : String(n)));
    // Back where it all began counts as not begun.
    const same = use === "order" ? next.every((n, i) => n === i) : !texts.some(Boolean);
    held.set(same ? [] : texts);
  };
  const release = () => {
    picked.set(null);
    other.set(null);
  };
  const all = () => judged() && right();
  const count = () => (use === "sort" ? pieces.filter((_, i) => now()[i] && ok(i)).length : pieces.filter((_, i) => ok(i)).length);
  const total = use === "sort" ? answer.filter(Boolean).length : pieces.length;
  const ways: Partial<Record<Question["use"], string>> = {
    order: "拖动，或点一下拿起再点目标位置",
    sort: "拖进框里，或点一下方块再点框",
    match: "拖动圆点，或依次点两端",
    connect: "拖动圆点，或依次点两端",
    assemble: "点词块放上去，或直接拖",
  };
  return {
    label: task.label,
    link: { look: () => "plain" },
    board: (width) =>
      use === "order" ? (
        <OrderBoard id={id + "-slip"} labels={pieces} width={width} order={order} set={set} held={picked} locked={checked} verdict={verdict} passed={all} />
      ) : use === "sort" ? (
        <SortBoard id={id + "-sort"} items={pieces.map((label) => ({ label }))} bins={places} single={task.one} width={width} places={spots} set={set} held={picked} locked={checked} verdict={verdict} passed={all} />
      ) : use === "assemble" ? (
        <WordBoard id={id + "-line"} lead={task.lead ?? ""} words={pieces} width={width} line={line} set={set} locked={checked} passed={all} />
      ) : (
        <LinkBoard id={id + "-link"} left={pieces} right={places} heads={task.heads ?? ["", ""]} directed={use === "connect"} width={width} links={spots} set={set} held={picked} heldRight={other} checked={judged} ok={ok} passed={all} />
      ),
    status: () => {
      if (!checked()) return ways[use]!;
      if (right()) return task.right ?? "全对。";
      return (use === "assemble" ? "" : "对了 " + count() + " 处，共 " + total + " 处。") + (task.wrong ?? (use === "assemble" ? "不对，再想想。" : ""));
    },
    ready: () => filled(task, now()),
    dirty: () => !empty(held.given()),
    checked,
    passed: all,
    clear: () => {
      release();
      held.set([]);
    },
    check: () => {
      release();
      held.check(true);
    },
    retry: () => held.check(false),
  };
};

// The reader goes all the way before anything is said. Then the picture stands
// before the first wrong step, and from there it can be done again.
const walk: Behaviour = (task, _, __, held = hold()) => {
  const path = firstWay(task.path!);
  const { given, checked } = held;
  const slipped = () => astray(task.path!, given());
  const wrong = () => slipped()?.at ?? -1;
  // Asked for without a try: how it ends.
  const shown = () => !!held.final && !held.asLeft && checked() && empty(given());
  const judged = () => checked() && !empty(given());
  const lost = () => judged() && wrong() >= 0;
  const all = () => checked() && wrong() < 0;
  const over = () => given().length === path.length;
  const back = () => held.set(given().slice(0, -1));
  return {
    label: task.label,
    link: {
      takes: () => !shown(),
      locked: () => checked() || over(),
      press: (id) => held.set([...given(), id]),
      look: (id) => {
        if (!lost()) return "plain";
        if (id === given()[wrong()]) return "wrong";
        return held.final && id === slipped()!.step.right[0] ? "right" : "plain";
      },
    },
    walk: {
      moves: () => (shown() ? path.map((step) => step.right[0]) : lost() ? given().slice(0, wrong()) : given()),
      said: () => (lost() ? (held.final && wrong() ? "前 " + wrong() + " 步都对，停在第 " : "停在第 ") + (wrong() + 1) + " 步" : shown() || over() ? "走完了，共 " + path.length + " 步" : "第 " + (given().length + 1) + " 步，共 " + path.length + " 步"),
      get back() {
        return !checked() && given().length ? back : undefined;
      },
    },
    status: () => {
      if (!checked()) return over() ? "" : "走完再检查";
      if (all()) return task.right ?? "全对。";
      return (wrong() ? "前 " + wrong() + " 步都对，第 " + (wrong() + 1) + " 步不对。" : "第 1 步就不对。") + (slip(task, given()) ?? task.wrong ?? "");
    },
    ready: over,
    dirty: () => given().length > 0,
    checked,
    passed: all,
    clear: () => held.set([]),
    check: () => held.check(true),
    retry: () => {
      held.set(lost() ? given().slice(0, wrong()) : []);
      held.check(false);
    },
    get labels() {
      return ["检查答案", all() ? "再走一遍" : wrong() ? "从这里重做" : "重做"] as const;
    },
  };
};

export const behaviours: Record<Question["use"], Behaviour> = {
  mark: choosing(false),
  pick: choosing(true),
  fill,
  reveal,
  write,
  order: moving,
  sort: moving,
  match: moving,
  connect: moving,
  assemble: moving,
  walk,
};
