// The few DOM operations Preact needs. Nothing here is shown: the tree is read
// back after every event and handed to the app as data.
export class El {
  static last = 0;
  id = ++El.last;
  nodeType = 1;
  parentNode: El | null = null;
  childNodes: El[] = [];
  attrs: Record<string, unknown> = {};
  style: Record<string, unknown> = {};
  localName: string;
  private words = "";
  constructor(localName: string) {
    this.localName = localName;
  }
  // Preact writes numbers as they are.
  get data(): string {
    return this.words;
  }
  set data(value: string) {
    this.words = String(value);
  }
  get ownerDocument() {
    return page;
  }
  get attributes() {
    return [];
  }
  get firstChild() {
    return this.childNodes[0] ?? null;
  }
  get nextSibling(): El | null {
    const all = this.parentNode?.childNodes;
    return all?.[all.indexOf(this) + 1] ?? null;
  }
  insertBefore(child: El, before: El | null) {
    child.remove();
    const at = before ? this.childNodes.indexOf(before) : -1;
    this.childNodes.splice(at < 0 ? this.childNodes.length : at, 0, child);
    child.parentNode = this;
    return child;
  }
  appendChild(child: El) {
    return this.insertBefore(child, null);
  }
  removeChild(child: El) {
    const at = this.childNodes.indexOf(child);
    if (at >= 0) this.childNodes.splice(at, 1);
    child.parentNode = null;
    return child;
  }
  remove() {
    this.parentNode?.removeChild(this);
  }
  setAttribute(name: string, value: unknown) {
    this.attrs[name] = value;
  }
  removeAttribute(name: string) {
    delete this.attrs[name];
  }
  addEventListener(name: string) {
    this.attrs["on" + name] = true;
  }
  removeEventListener(name: string) {
    delete this.attrs["on" + name];
  }
}
export const page = {
  createElement: (name: string) => new El(name),
  createElementNS: (_: string, name: string) => new El(name),
  createTextNode(data: string) {
    const node = new El("");
    node.nodeType = 3;
    node.data = data;
    return node;
  },
};
