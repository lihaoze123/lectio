import { Text, View, reduceMotion, token, type JSX } from "nsh";
import { Button, Dialog, TextView, Toolbar } from "nsh/base";
import { compact, motion, type as fonts, type Scale } from "./theme";

export function Sequence(props: {
  id: string;
  pages: readonly number[];
  step: number;
  move: (n: number) => void;
  interactive: boolean;
}) {
  function number(page: number, n: number) {
    return (
      <View
        class="items-center justify-center rounded-full transition-colors"
        style={{
          width: compact() ? 20 : 30,
          height: compact() ? 20 : 30,
          backgroundColor: n === props.step ? token("primary") : "transparent",
          transitionDuration: reduceMotion() ? 0 : motion.normal,
        }}
      >
        <Text
          style={{
            fontSize: compact() ? fonts.small : fonts.label,
            fontFamily: fonts.latin,
            fontWeight: n <= props.step ? "600" : "400",
            color: token(
              n === props.step
                ? "primary-foreground"
                : n < props.step
                  ? "foreground"
                  : "muted-foreground",
            ),
          }}
        >
          {page}
        </Text>
      </View>
    );
  }
  return (
    <If
      when={props.interactive}
      else={
        <View class="flex-row justify-between">{props.pages.map((page, i) => number(page, i + 1))}</View>
      }
    >
      <Toolbar accessibilityLabel="按访问顺序定位步骤" class="w-full">
        {props.pages.map((page, i) => (
          <Button
            testID={props.id + "seek-" + (i + 1)}
            accessibilityLabel={"第 " + (i + 1) + " 步，访问 " + page}
            selected={props.step === i + 1}
            onPress={() => props.move(i + 1)}
            class="flex-1 items-center justify-center border-2 border-transparent focus-visible:border-ring hover:bg-muted active:bg-border rounded-lg transition"
            style={{ height: 48, transitionDuration: reduceMotion() ? 0 : motion.fast }}
          >
            {number(page, i + 1)}
          </Button>
        ))}
      </Toolbar>
    </If>
  );
}

export function LabDialog(props: { open: boolean; close: () => void; children: JSX.Element }) {
  return (
    <Dialog
      open={props.open}
      animation={reduceMotion() ? "none" : "fade"}
      accessibilityLabel="FIFO 推演"
      onOpenChange={(event) => {
        if (!event.open) props.close();
      }}
      class="flex-1 bg-background"
    >
      {props.children}
    </Dialog>
  );
}

export function Prose(props: { markdown: string; scale: Scale }) {
  return (
    <TextView
      markdown={props.markdown}
      selectable
      options={{ html: false, math: true }}
      class="text-secondary-foreground"
      styles={{
        paragraph: {
          fontFamily: fonts.display,
          fontSize: fonts.body(props.scale),
          lineHeight: fonts.leading(props.scale),
        },
        heading1: {
          color: token("foreground"),
          fontFamily: fonts.display,
          fontSize: fonts.title(),
          lineHeight: compact() ? 36 : 52,
          letterSpacing: -0.6,
          fontWeight: "700",
        },
        heading2: {
          color: token("foreground"),
          fontFamily: fonts.display,
          fontSize: fonts.section(),
          lineHeight: compact() ? 32 : 36,
          fontWeight: "700",
          marginTop: 0,
        },
      }}
    />
  );
}
