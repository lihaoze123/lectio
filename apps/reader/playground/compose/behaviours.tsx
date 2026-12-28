// What can be done with parts. It runs in the app, never in the lesson, which is
// told only whether a question was solved. A behaviour remembers which part was touched and
// judges it. It works on ids alone and never asks what the content is.
import { Image, View, computed, signal, type InputRef } from "nsh";
import { Input } from "nsh/base";
import { hit, ink, t, tint, tool } from "../../src/ui/design/theme";
import { scaled } from "../primitives/kit";
import check from "../../src/ui/icons/check.svg";
import cross from "../../src/ui/icons/close.svg";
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
};
export type Behaviour = (task: Question, parts: () => readonly string[], id: string) => Run;

function choosing(one: boolean): Behaviour {
  return (task, parts) => {
    const among = () => task.among ?? parts();
    const answer = task.answer ?? [];
    const chosen = signal<readonly string[]>([]);
    const checked = signal(false);
    const passed = computed(() => chosen().length === answer.length && answer.every((id) => chosen().includes(id)));
    const has = (id: string) => chosen().includes(id);
    return {
      label: task.label,
      link: {
        takes: (id) => among().includes(id),
        locked: checked,
        press: (id) => chosen.set(has(id) ? chosen().filter((x) => x !== id) : one ? [id] : [...chosen(), id]),
        look: (id): Look => {
          if (!checked()) return !has(id) ? "plain" : one ? "picked" : "marked";
          // A single choice shows only its own verdict, so a second try is still a try.
          if (has(id)) return answer.includes(id) ? "right" : "wrong";
          return !one && answer.includes(id) ? "missed" : "plain";
        },
      },
      status: () => {
        if (!checked()) return one ? (chosen().length ? "" : "点一处") : chosen().length ? "已标 " + chosen().length + " 处" : "点一下标上，再点一下去掉";
        // Several wrong at once: speak about the one touched first.
        const slip = chosen().find((id) => !answer.includes(id) && task.notes?.[id]);
        return (passed() ? task.right : slip ? task.notes![slip] : task.wrong) ?? (passed() ? "对。" : "不对，再想想。");
      },
      ready: () => chosen().length > 0,
      dirty: () => !one && chosen().length > 0,
      checked,
      passed: () => checked() && passed(),
      clear: () => chosen.set([]),
      check: () => checked.set(true),
      retry: () => checked.set(false),
    };
  };
}

const normal = (s: string) => s.normalize("NFKC").trim();
const fill: Behaviour = (task, _, id) => {
  const blanks = task.blanks ?? [];
  const values = blanks.map(() => signal(""));
  const refs: InputRef[] = [];
  const checked = signal(false);
  const focused = signal(-1);
  const ok = (i: number) => normal(values[i]()) === normal(blanks[i].answer);
  const right = () => blanks.filter((_, i) => ok(i)).length;
  const ready = () => values.every((v) => normal(v()) !== "");
  const passed = () => checked() && right() === blanks.length;
  return {
    label: task.label,
    link: {
      // The verdict lies on the blank itself. The words around it were given.
      look: () => "plain",
      blank: (part) => {
        const i = blanks.findIndex((b) => b.part === part);
        if (i < 0) return undefined;
        const size = blanks[i].answer.length;
        return {
          node: (whole) => (
            <View>
            <Input
              ref={(node) => {
                refs[i] = node;
              }}
              testID={id + "-blank-" + i}
              accessibilityLabel={"第 " + (i + 1) + " 处空" + (checked() ? (ok(i) ? "，正确" : "，不对") : "")}
              value={values[i]()}
              onChange={(e) => values[i].set(e.value)}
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
                const next = values.findIndex((v) => !normal(v()));
                if (next >= 0) refs[next]?.focus();
                else checked.set(true);
              }}
              style={{
                ...(whole ? tool.prompt : blanks[i].code ? t.type.code : tool.content),
                width: scaled(whole ? Math.max(t.space[48], size * 12 + t.space[24]) : Math.max(t.space[48], size * 10 + t.space[48])),
                height: scaled(whole ? t.space[48] : hit(t.space[32])),
                paddingHorizontal: t.space[4],
                textAlign: "center",
                fontVariant: "tabular-nums",
                color: ink("title"),
                backgroundColor: checked() && ok(i) ? ink("correctSurface") : tint("tile"),
                borderRadius: whole ? t.radius.control : t.radius.small,
                borderCurve: "continuous",
                boxShadow:
                  "inset 0 0 0 " +
                  (focused() === i ? t.component.focus.width : t.optical.step) +
                  "px " +
                  (checked() ? ink(ok(i) ? "success" : "error") : focused() === i ? ink("action") : tint("divider")),
              }}
            />
              <If when={checked()}>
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
        ? passed()
          ? (task.right ?? "全对。")
          : "对了 " + right() + " 处，共 " + blanks.length + " 处。" + (task.wrong ?? "")
        : "填好后按回车",
    ready,
    dirty: () => values.some((v) => v() !== ""),
    checked,
    passed,
    clear: () => values.forEach((v) => v.set("")),
    check: () => checked.set(true),
    retry: () => checked.set(false),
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

export const behaviours: Record<string, Behaviour> = {
  mark: choosing(false),
  pick: choosing(true),
  fill,
  reveal,
};
