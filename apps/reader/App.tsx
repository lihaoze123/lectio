import { mount } from "nsh";
import { Window } from "nsh/desktop";
import { setLocale } from "nsh/i18n";
import { Preview } from "reader-native";
import { DesktopApp } from "./src/desktop/desktop";
import { AuthorPreview, initialSize } from "./src/desktop/preview";
import { installDesign } from "./src/ui/design/theme";

// This reader has no other language yet, and will not get one before it is made anew.
setLocale("zh-CN");
installDesign();
mount(() => {
  const preview = Preview.options();
  if (preview)
    return (
      <Window id="main" title="Lectio · 作者预览" defaultSize={initialSize(preview)} restoreBounds={false}>
        {() => <AuthorPreview options={preview} />}
      </Window>
    );
  return <Window id="main">{() => <DesktopApp />}</Window>;
});
