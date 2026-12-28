// A lesson that never finishes one of its events. Only Compose.test.tsx opens it.
import { View, mount } from "nsh";
import { LessonView } from "../../playground/compose/lesson";
import { native } from "../../playground/compose/native";
import { runLessonsIn } from "../../playground/compose/sandbox";

runLessonsIn(native);

const program = `
const { jsx } = require("lectio/jsx-runtime");
const { Board, Button, Text, useState } = require("lectio");
const Stuck = () => {
  const [n, set] = useState(0);
  return [
    jsx(Text, { children: "数到 " + n }),
    jsx(Button, { onPress: () => set(n + 1), children: "加一" }),
    jsx(Button, { onPress: () => { for (;;); }, children: "停不下来" }),
  ];
};
module.exports.default = () => jsx(Board, { children: [jsx("p", { children: "试一下" }), jsx(Stuck, {})] });
`;
mount(() => (
  <View style={{ padding: 24 }}>
    <LessonView id="stuck" lesson={{ program, manifest: { questions: [], formulas: {} } }} />
  </View>
));
