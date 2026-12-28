import { host } from "nsh";
import { checker } from "../playground/compose/check";
import { reason, type Sandbox } from "../playground/compose/sandbox";
import { sdk } from "../playground/compose/sdk.generated";
import { shapes, words } from "../playground/compose/words.generated";

const check = checker(shapes, words);
/** A frame of the browser's, made by page/host.js. One event at a time, in order. */
export const frame: Sandbox = (program, took, stopped) => {
  let vm: number | undefined;
  let over = false;
  const end = () => {
    over = true;
    if (vm !== undefined) void host.call("lesson.close", { id: vm }).catch(() => {});
  };
  let line: Promise<void>;
  const take = async (turn: () => Promise<string>) => {
    if (over) return;
    try {
      const text = await turn();
      if (!over) took(check(text));
    } catch (error) {
      if (over) return;
      end();
      stopped(reason(error));
    }
  };
  line = take(async () => {
    const started = (await host.call("lesson.open", { sdk, program })) as { id: number; turn: string };
    vm = started.id;
    // Closed while it was still starting.
    if (over) end();
    return started.turn;
  });
  return {
    send(event) {
      line = line.then(() => take(() => host.call("lesson.send", { id: vm!, event: JSON.stringify(event) }) as Promise<string>));
    },
    close: end,
  };
};
