import type { Asset, Book } from "../learning/content";
import type { Preferences, Storage, Visit } from "../learning/state";

export type Edition = Pick<Book, "id" | "version" | "author" | "title" | "subtitle"> & {
  key: string;
  lectures: number;
  concepts: number;
  questions: number;
  limited: number;
  archived: boolean;
};

export type Index = {
  root: string;
  selected: string | null;
  books: Edition[];
  included?: string[];
  extraCopies?: boolean;
  looseCopies?: { file: string; entry: Edition }[];
  preferences: Preferences | null;
};
export type Source = { homepage?: string; license?: string; repository?: string; sourceRevision?: string };
export type Preview = {
  copyOnly?: boolean;
  entry: Edition;
  action: "add" | "restore" | "open" | "repair" | "recover" | "recoverRepair";
  previous?: Edition;
  confirmation?: string;
  manifest: Source;
  file: string;
};
export type Volume = {
  storage: Storage;
  book: Book;
  key: string;
};
export type DesktopContext = {
  preview?: boolean;
  previewInput?: import("../learning/preview-input").PreviewInput;
  previewVisits?: () => Visit[];
  previewTrace?: { lecture: string; id: string };
  temporary?: boolean;
  onTemporary?: () => void;
  reveal?: () => Promise<boolean>;
  key: string;
  root: string;
  source: Source;
  assets: Asset[];
  catalog: () => Index;
  manage: () => void;
  add: () => void;
  rail?: { settingsFocus?: boolean; y: number; pending?: string };
  switchTo: (entry: Edition, onShelf: boolean) => void;
};

export function secondary(key: string, index: Index) {
  // Stable across sorting, archive recovery and new editions.
  const id = index.books.find((b) => b.key === key)?.id ?? key;
  let seed = 0;
  for (const c of id) seed = (seed * 31 + c.charCodeAt(0)) | 0;
  return ((seed ^ (seed >>> 8)) & 1) !== 0;
}
export function editionHint(b: Edition, index: Index, rail = false) {
  const collisions = index.books.filter(
    (other) =>
      other.key !== b.key &&
      other.author === b.author &&
      other.title === b.title &&
      other.version === b.version,
  );
  if (rail && collisions.length) {
    // Put the distinguishing part first so truncation cannot hide it.
    const others = collisions.map((v) => v.id);
    const words = b.id.split(/[.\-_/]+/).filter(Boolean);
    const tokens = others.map((id) => new Set(id.split(/[.\-_/]+/)));
    const distinctive = words.filter((word) => tokens.every((t) => !t.has(word)));
    const readable = distinctive.find((word) => word.length > 1 && word.length <= 26) ?? distinctive[0];
    if (readable && readable.length <= 26) return readable + "　" + b.version;
    for (let at = Math.max(0, b.id.length - 14); at >= 0; at--) {
      const slice = b.id.slice(at, at + 14);
      if (others.every((id) => !id.includes(slice)))
        return (at ? "…" : "") + slice + (at + 14 < b.id.length ? "…" : "") + "　" + b.version;
    }
    return b.id + "　" + b.version;
  }
  return b.author + "　" + b.version + (collisions.length ? "　" + b.id : "");
}
export function localPath(s: string) {
  let value = s.trim();
  if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'")))
    value = value.slice(1, -1);
  if (/^file:\/\//i.test(value)) value = fileFromDrop([value]);
  if (!value.startsWith("/") && !value.startsWith("~/"))
    throw Error("请填写本机文件的完整路径，例如 ~/Downloads/教材.lectio");
  if (!value.toLowerCase().endsWith(".lectio")) throw Error("请选择以 .lectio 结尾的教材文件");
  return value;
}

export function describeError(raw: string) {
  const message = raw.replace(/^Error: /, "");
  if (/^(书库副本|书库索引|学习记录|学习目录)/.test(message)) return message.split("\n")[0];
  if (/JSON|EOF|expected value|invalid type|UTF-8|格式无效|trailing characters/i.test(message))
    return "教材文件不完整或格式有误。请重新获取原文件。";
  if (/No such file|not found|os error 2\b/.test(message))
    return "找不到文件。请确认文件没有移动，或修改路径后再试。";
  if (/Permission denied|os error 13/.test(message)) return "没有读取权限。请将文件保存到个人目录后再试。";
  if (/os error 40|普通文件/.test(message)) return "请直接选择教材原件，不能使用目录或符号链接。";
  if (message.startsWith("book.") || message.startsWith("manifest.") || message.startsWith("assets["))
    return "教材未通过内容检查。请联系作者，并附上错误详情。";
  return message;
}

// Local file URIs only. URLs in lesson content never reach this handler.
export function fileFromDrop(uris: string[]) {
  if (uris.length !== 1) throw Error("请一次添加一本教材");
  const match = /^file:\/\/(?:localhost)?(\/[^?#]*)$/i.exec(uris[0]);
  if (!match) throw Error("请拖入本机的 .lectio 文件");
  const path = decodeURIComponent(match[1]);
  if (path.includes("\0")) throw Error("文件名无效");
  return path;
}
