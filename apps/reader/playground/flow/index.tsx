// A lesson from start to finish, on the settled design. Nothing here is saved.
import { signal, untracked } from "nsh";
import { Learning } from "../../src/flow/app";
import { sampleFlow } from "./samples";

export function LearningFlow(props: { exit?: () => void }) {
  // The specimen can be opened anew, as on the very first day.
  const doors = { exit: props.exit, anew: () => anew() };
  const flow = signal(sampleFlow("midway", Date.now, doors));
  const anew = () => {
    flow.set(sampleFlow("first", Date.now, doors));
  };
  return (
    <Each of={[flow()]} key={(f) => f}>
      {(f) => <Learning flow={untracked(f)} />}
    </Each>
  );
}
