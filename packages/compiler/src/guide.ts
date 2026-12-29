// The list of parameters in the writing guide, taken from the code. What a
// component is for, and when not to use it, is written there by hand.
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import ts from "typescript";
import { shapes } from "./lesson.ts";

export const guide = resolve(import.meta.dirname, "../../../skills/lesson/SKILL.md");
// Put in by the compiler, never written by an author.
const inner = ["Question", "Tex", "Formula", "Cite", "Photo", "Notes", "Note"];
const hidden: Record<string, string[]> = { Code: ["data"], Diagram: ["data"] };

export function parameters() {
  const file = resolve(import.meta.dirname, "../sdk/index.ts");
  const config = ts.parseConfigFileTextToJson("", readFileSync(resolve(import.meta.dirname, "../tsconfig.json"), "utf8")).config;
  const { options } = ts.convertCompilerOptionsFromJson(config.compilerOptions, resolve(import.meta.dirname, ".."));
  const program = ts.createProgram([file], options);
  const checker = program.getTypeChecker();
  const source = program.getSourceFile(file)!;
  const lines: string[] = [];
  for (const symbol of checker.getExportsOfModule(checker.getSymbolAtLocation(source)!)) {
    const { name } = symbol;
    if (!/^[A-Z]/.test(name) || name === "Fragment" || inner.includes(name) || name in shapes && name !== "Option") continue;
    const at = symbol.valueDeclaration;
    if (!at) continue;
    const call = checker.getTypeOfSymbolAtLocation(symbol, at).getCallSignatures()[0];
    if (!call) continue;
    const props = checker.getTypeOfSymbolAtLocation(call.parameters[0], at).getProperties();
    const said = props
      .filter((p) => !["children", "key", "jsx", "ref"].includes(p.name) && !hidden[name]?.includes(p.name))
      .map((p) => {
        const type = checker.typeToString(checker.getNonNullableType(checker.getTypeOfSymbolAtLocation(p, at)), at, ts.TypeFormatFlags.NoTruncation | ts.TypeFormatFlags.InTypeAlias);
        // Where it lies on this computer is nobody's business.
        return p.name + (p.flags & ts.SymbolFlags.Optional ? "?" : "") + ": " + (type === "{}" ? "unknown" : type.replace(/import\("[^"]*"\)\./g, ""));
      });
    lines.push("<" + name + "> " + (said.join("; ") || "没有属性"));
  }
  for (const [name, shape] of Object.entries(shapes)) {
    if (name === "Option") continue;
    const said = Object.entries(shape.shape).map(([key, value]) => {
      const takes = (x: unknown) => (value as { safeParse: (x: unknown) => { success: boolean } }).safeParse(x).success;
      const type = !takes("a") && takes(true) ? "boolean" : takes(["a"]) && !takes({ position: 1 }) ? "string[]" : takes(["a"]) ? "Spot | Spot[]" : takes({ position: 1 }) ? "Spot" : takes(1) ? "string | number" : "string";
      return key + (takes(undefined) ? "?" : "") + ": " + type;
    });
    if (name === "Walk") said.push("answer: (moves: string[]) => string | number | (string | number)[] | undefined");
    lines.push("<" + name + "> " + (said.join("; ") || "没有属性"));
  }
  return lines.join("\n");
}
export const within = (text: string, list: string) => text.replace(/(<!-- 参数由代码生成.*?-->\n+```text\n)[\s\S]*?(\n```)/, (_, a, b) => a + list + b);

if (import.meta.main) writeFileSync(guide, within(readFileSync(guide, "utf8"), parameters()));
