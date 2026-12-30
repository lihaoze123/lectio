# 在 Linux 上安装 Lectio

供 x86_64 的 Linux 图形桌面使用，以 Ubuntu 24.04 为准。装好后不用联网。

## 安装

**Ubuntu、Debian**　双击 `Lectio-版本-linux-x86_64.deb`，或在终端里运行：

```sh
sudo apt install ./Lectio-*-linux-x86_64.deb
```

装好后在应用列表里打开 Lectio，也可以直接双击 `.lectio` 文件。

**Arch Linux**　在终端里运行：

```sh
sudo pacman -U Lectio-*-linux-x86_64.pkg.tar.zst
```

**其他发行版**　用 AppImage，一个文件，不用安装：

```sh
chmod +x Lectio-*.AppImage && ./Lectio-*.AppImage
```

提示没有 FUSE 时，在后面加 `--appimage-extract-and-run`。也可以解压 `.tar.gz`，运行里面的 `Lectio`，整个文件夹要放在一起。这两种装法，双击 `.lectio` 不会打开它，可以把文件拖进窗口。

系统里要有 GTK 4.14、glibc 2.39 或更新的版本，和一套中文字体。Ubuntu 上是 `libgtk-4-1` 和 `fonts-noto-cjk`，装 deb 时会一起装上。NixOS 可以用带 GTK 4 的 `steam-run ./Lectio/Lectio`。

下载的文件可以用旁边的 `SHA256SUMS` 核对：`sha256sum -c SHA256SUMS`。

## 打不开时

- **提示缺少库或 `GLIBC` 版本**　系统太旧。不要手动替换系统的 glibc。
- **中文显示成方框**　装一套中文字体，再重新打开。
- **画面异常**　用 `GSK_RENDERER=cairo` 启动，改用软件渲染。

## 学习记录在哪

在 `~/.local/share/dev.lectio.reader/Learning`，设置了 `XDG_DATA_HOME` 就在那下面。换电脑时用应用里的“备份学习记录”。卸载应用不会删掉它。
