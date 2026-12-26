// Only the historical Learning.tsx entry imports the prototype lesson material.
import { View } from "nsh";
import type { Question } from "./content";
import { Walkthrough, QueueSnapshot } from "../playground/queues";
import { Checkpoint } from "../playground/practice";
import { sample } from "../lab/sample.generated";
import { t } from "../ui/design/theme";
import image from "../playground/memory.svg";

export const legacy = {
  trace: sample.blocks.find((b) => b.kind === "fifo")!,
  focusAfter: (visit: { section: string } | null, main: { lecture: string } | null) =>
    visit?.section === "fault" && main?.lecture === "replacement",
  illustration: (id: string) => (id === "replacement" ? image : undefined),
  steps: (seek: (v: number) => void, position: number) => <Walkthrough seek={seek} position={position} />,
  prediction: (item: Question | undefined, end: () => void) => (
    <View style={{ gap: t.gap.paragraph }}>
      <QueueSnapshot step={11} />
      <Checkpoint item={item?.parts ? undefined : item} onReplay={end} />
    </View>
  ),
};
