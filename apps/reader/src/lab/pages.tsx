import { Image, Text, View, signal, token } from "nsh";
import { compact, pages, material, type as fonts } from "../ui/theme";
import arrow from "./arrow.svg";

// The pitch includes the gap, so a move of one position always aligns with
// the old slot. Ink, paper and bevel identify a page in both diagrams.
export function Page(props: { page?: number; width: number }) {
  const size = () => props.width * 0.84;
  const depth = () => Math.round(size() * 0.086);
  const pigment = () => pages[(props.page ?? 1) - 1];
  return (
    <View class="items-center justify-center" style={{ width: props.width, height: size() }}>
      <If
        when={props.page != null}
        else={
          <View
            class="items-center justify-center border border-dashed border-input"
            style={{ width: size(), height: size(), borderRadius: size() * 0.19 }}
          >
            <Text class="text-muted-foreground" style={{ fontSize: fonts.small }}>
              空
            </Text>
          </View>
        }
      >
        <View
          style={{
            width: size(),
            height: size(),
            borderRadius: size() * 0.19,
            backgroundColor: pigment().edge,
            boxShadow: material.shadow,
            borderWidth: 1,
            borderColor: pigment().edge,
          }}
        >
          <View
            class="items-center justify-center"
            style={{
              width: "100%",
              flex: 1,
              marginBottom: depth(),
              borderRadius: size() * 0.18,
              backgroundColor: pigment().base,
              backgroundImage: "linear-gradient(150deg, " + pigment().top + ", " + pigment().base + ")",
              boxShadow: material.edge,
            }}
          >
            <Text
              style={{
                fontFamily: fonts.latin,
                fontSize: size() * 0.47,
                fontWeight: "600",
                color: pigment().ink,
              }}
            >
              {props.page}
            </Text>
          </View>
        </View>
      </If>
    </View>
  );
}

export function Figure(props: { alt: string }) {
  const width = signal(0);
  const loaded = signal(false);
  const failed = signal(false);
  const pitch = () => Math.min(54, width() / 9.6);
  return (
    <View class="items-center gap-3" onLayout={(e) => width.set(e.bounds.size.width)}>
      <View class="flex-row justify-center items-center" accessible accessibilityLabel={props.alt}>
        {[1, 2, 3, 4].map((n) => (
          <Page page={n} width={pitch()} />
        ))}
        <Image
          testID="queue-image"
          src={arrow}
          accessible={false}
          style={{
            width: pitch() * 1.5,
            height: pitch() * 0.48,
            tintColor: token("muted-foreground"),
            objectFit: "contain",
          }}
          onLoad={() => loaded.set(true)}
          onError={() => failed.set(true)}
        />
        {[2, 3, 4, 5].map((n) => (
          <Page page={n} width={pitch()} />
        ))}
      </View>
      <Text
        testID={loaded() ? "figure-ready" : "figure-caption"}
        class="text-muted-foreground"
        style={{ fontSize: compact() ? fonts.small : fonts.ui }}
      >
        {failed() ? props.alt : "四个页框的第 7 步，换出页面 1，装入页面 5"}
      </Text>
    </View>
  );
}
