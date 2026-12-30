// The Chinese font of Windows has no medium. See src/ui/design/theme.ts.
import { expect, open, test } from "nsh/test";

for (const [platform, medium] of [["linux", 500], ["macos", 500], ["windows", 600]] as const)
  test(`字重：${platform} 上加重一档是 ${medium}`, async () => {
    const app = await open("./Weight.tsx", { platform });
    expect(app.texts().join("")).toContain(`${medium} ${medium} ${medium} 400 700 Geist`);
  });
