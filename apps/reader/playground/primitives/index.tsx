import { Adjust } from "./adjust";
import { Assemble } from "../../src/primitives/assemble";
import { Fill } from "./fill";
import { Connect, Match } from "../../src/primitives/link";
import { MarkText } from "./mark";
import { Order } from "../../src/primitives/order";
import { Classify, Place } from "../../src/primitives/sorter";
import { Judge, Multiple, Single } from "./choose";
import { Rate } from "./rate";
import { Recall, Rubric } from "./reflect";
import { Reveal } from "./reveal";

export const primitives = [
  { id: "order", title: "排序", icon: "swap" },
  { id: "classify", title: "分类", icon: "sort" },
  { id: "place", title: "放置", icon: "stack" },
  { id: "match", title: "配对", icon: "match" },
  { id: "connect", title: "连线", icon: "path" },
  { id: "assemble", title: "拼装", icon: "assemble" },
  { id: "adjust", title: "调节", icon: "settings" },
  { id: "mark", title: "标记", icon: "marker" },
  { id: "fill", title: "填空", icon: "blank" },
  { id: "judge", title: "判断", icon: "judge" },
  { id: "single", title: "单选", icon: "single" },
  { id: "multiple", title: "多选", icon: "multiple" },
  { id: "recall", title: "回忆", icon: "recall" },
  { id: "reveal", title: "揭示", icon: "reveal" },
  { id: "rate", title: "自评", icon: "rate" },
  { id: "rubric", title: "评价要点", icon: "rubric" },
] as const;

export function Primitive(props: { page: string }) {
  return (
    <>
      <If when={props.page === "order"}>
        <Order />
      </If>
      <If when={props.page === "classify"}>
        <Classify />
      </If>
      <If when={props.page === "place"}>
        <Place />
      </If>
      <If when={props.page === "match"}>
        <Match />
      </If>
      <If when={props.page === "connect"}>
        <Connect />
      </If>
      <If when={props.page === "assemble"}>
        <Assemble />
      </If>
      <If when={props.page === "adjust"}>
        <Adjust />
      </If>
      <If when={props.page === "mark"}>
        <MarkText />
      </If>
      <If when={props.page === "fill"}>
        <Fill />
      </If>
      <If when={props.page === "judge"}>
        <Judge />
      </If>
      <If when={props.page === "single"}>
        <Single />
      </If>
      <If when={props.page === "multiple"}>
        <Multiple />
      </If>
      <If when={props.page === "recall"}>
        <Recall />
      </If>
      <If when={props.page === "reveal"}>
        <Reveal />
      </If>
      <If when={props.page === "rate"}>
        <Rate />
      </If>
      <If when={props.page === "rubric"}>
        <Rubric />
      </If>
    </>
  );
}
