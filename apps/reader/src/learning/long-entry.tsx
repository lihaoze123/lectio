import { type InputRef, type ScrollRef, cleanup, fontScale, keyboardFrame, platform, windowSize } from "nsh";
import { Input, type InputProps } from "nsh/base";
import { t, type } from "../ui/design/theme";

type Props = Omit<InputProps, "ref"> & { ref?: (node: InputRef) => void };

// NSH 0.11 forwards ScrollTo to a multiline input on Linux, though
// InputRef only declares the editing methods. Leave older hosts alone.
function scrollable(node: InputRef): node is InputRef & Pick<ScrollRef, "scrollTo"> {
  return "scrollTo" in node && typeof node.scrollTo === "function";
}

// The single-line GtkText takes seconds to move the caret through a long
// unbroken answer. Keep the same GtkTextView for the entire edit. Switching
// editors at a length threshold loses focus, selection and undo history.
export function LongEntry(props: Props) {
  function height() {
    const row = Math.ceil(type().body.lineHeight * fontScale());
    const padding = t.space[8] * 2;
    const available = windowSize().height - keyboardFrame().height;
    const rows = Math.floor((available / 3 - padding) / row);
    return padding + row * Math.min(props.multiline ? 6 : 4, Math.max(2, rows));
  }
  if (platform.os !== "linux")
    return <Input {...props} style={[props.style, props.multiline && { maxHeight: height() }]} />;

  let input: InputRef | undefined;
  let previousHeight = 0;
  let caretY = 0;
  let offset = -1;
  cleanup(() => {
    input = undefined;
  });

  function revealCaret(next: number) {
    if (previousHeight !== next || offset < 0 || !input || !scrollable(input)) return;
    // The viewport starts at zero before the first overflow. At the end
    // use an upper bound and let GTK clamp it to the measured extent.
    if (offset === props.value?.length) {
      input.scrollTo({ y: offset * type().body.lineHeight * fontScale(), animated: false });
    } else if (caretY > next) {
      input.scrollTo({ y: caretY - next / 2, animated: false });
    }
  }

  return (
    <Input
      {...props}
      ref={(node) => {
        input = node;
        props.ref?.(node);
      }}
      multiline
      submitBehavior={props.submitBehavior ?? (props.multiline ? "newline" : "submit")}
      style={[props.style, { maxHeight: height() }]}
      onSelectionChange={(event) => {
        offset = event.start === event.end ? event.end : -1;
        props.onSelectionChange?.(event);
      }}
      onCaretMove={(event) => {
        caretY = event.bounds.origin.y;
        props.onCaretMove?.(event);
      }}
      onBlur={() => {
        caretY = 0;
        offset = -1;
        props.onBlur?.();
      }}
      onLayout={(event) => {
        const next = event.bounds.size.height;
        // GTK interrupts scrolling when a paste grows the box. Its new
        // selection and wrapped line positions may arrive after layout.
        if (previousHeight > 0 && previousHeight < next && Math.ceil(next) >= height())
          requestAnimationFrame(() => requestAnimationFrame(() => revealCaret(next)));
        previousHeight = next;
        props.onLayout?.(event);
      }}
    />
  );
}
