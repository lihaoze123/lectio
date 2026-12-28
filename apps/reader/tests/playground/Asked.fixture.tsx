// Questions made to be practised, put into a lesson as they are. Only Compose.test.tsx opens it.
import { Scroll, View, mount } from "nsh";
import { LessonView } from "../../playground/compose/lesson";
import { lessons } from "../../playground/compose/lessons.generated";
import { native } from "../../playground/compose/native";
import { runLessonsIn } from "../../playground/compose/sandbox";

runLessonsIn(native);
mount(() => (
  <Scroll class="flex-1">
    <View style={{ padding: 24 }}>
      <LessonView id="asked" lesson={lessons["replacement.practice"]} />
      <LessonView id="more" lesson={lessons["translation.practice"]} />
    </View>
  </Scroll>
));
