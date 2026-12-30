{
  description = "Lectio: Fenix Rust and Native Shell development environment";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
    fenix = {
      url = "github:nix-community/fenix";
      inputs.nixpkgs.follows = "nixpkgs";
    };
  };

  outputs =
    {
      nixpkgs,
      fenix,
      ...
    }:
    let
      systems = [
        "x86_64-linux"
        "aarch64-linux"
        "aarch64-darwin"
      ];
      forAllSystems = nixpkgs.lib.genAttrs systems;
      environments = forAllSystems (
        system:
        let
          pkgs = nixpkgs.legacyPackages.${system};
          rust = fenix.packages.${system};
          toolchain = rust.combine [
            (rust.stable.withComponents [
              "cargo"
              "rustc"
              "rustfmt"
              "clippy"
              "rust-src"
              "rust-analyzer"
            ])
          ];
          nsh =
            let
              inherit (pkgs)
                lib
                stdenv
                fetchurl
                autoPatchelfHook
                wrapGAppsHook4
                gtk4
                webkitgtk_6_0
                glib-networking
                gsettings-desktop-schemas
                stdenvNoCC
                ;
              version = "0.11.0";
              releases = {
                x86_64-linux = {
                  archive = "nsh-linux-x86_64.tar.gz";
                  hash = "sha256-UYyFNs6cS7z0e1gnr3BAQCeiu30ofAXxU30Nu91Nwoc=";
                };
                aarch64-linux = {
                  archive = "nsh-linux-arm64.tar.gz";
                  hash = "sha256-wrdb25HufrZa90sm8qdPfkRuc8ZnXvfblmbK6htwQN4=";
                };
                aarch64-darwin = {
                  archive = "nsh-macos-arm64.tar.gz";
                  hash = "sha256-CiJsAvX+2fIlk5T4qr0P+1u9vfImcR6kvkKWOcqRdhw=";
                };
              };
              release = releases.${stdenv.hostPlatform.system};
              releaseUrl = "https://github.com/longbridge/nsh/releases/download/v${version}";
              webRuntime = fetchurl {
                url = "${releaseUrl}/nsh-web.tar.gz";
                hash = "sha256-9AsPrOjY9svl4vChqap2w5BtkVstWG2v2LJc4QVysQ0=";
              };
            in
            stdenvNoCC.mkDerivation {
              pname = "nsh";
              inherit version;
              src = fetchurl {
                url = "${releaseUrl}/${release.archive}";
                inherit (release) hash;
              };

              nativeBuildInputs = lib.optionals stdenv.hostPlatform.isLinux [
                autoPatchelfHook
                wrapGAppsHook4
              ];
              buildInputs = lib.optionals stdenv.hostPlatform.isLinux [
                gtk4
                webkitgtk_6_0
                glib-networking
                gsettings-desktop-schemas
                stdenv.cc.cc.lib
              ];
              dontConfigure = true;
              dontBuild = true;
              # Keep the CLI beside its runtime: it resolves ../runtime from its executable.
              installPhase = ''
                runHook preInstall
                mkdir -p "$out"
                cp -r bin runtime "$out/"
                tar -xzf ${webRuntime} -C "$out" --strip-components=1
                install -Dm644 LICENSE-APACHE "$out/share/licenses/nsh/LICENSE-APACHE"
                runHook postInstall
              '';
              preFixup = lib.optionalString stdenv.hostPlatform.isLinux ''
                # wrapGAppsHook normally wraps bin/* only; the native runners need it too.
                # Skip non-executable linker assets (e.g. `nsh-linux-app.link` in NSH 0.8+).
                for runner in "$out"/runtime/linux/nsh-linux-*; do
                  if [ -f "$runner" ] && [ -x "$runner" ]; then
                    wrapGApp "$runner"
                  fi
                done
              '';

              meta = {
                description = "Native Shell UI framework CLI and native/web runtimes";
                homepage = "https://nsh.dev/";
                license = lib.licenses.asl20;
                platforms = builtins.attrNames releases;
                mainProgram = "nsh";
                sourceProvenance = [ lib.sourceTypes.binaryNativeCode ];
              };
            };
          linuxLibraries = with pkgs; [
            gtk4
            webkitgtk_6_0
            glib-networking
          ];
        in
        {
          inherit nsh;
          shell = pkgs.mkShell {
            nativeBuildInputs = [ pkgs.rustPlatform.bindgenHook ];
            packages = [
              toolchain
              nsh
              pkgs.pkg-config
              pkgs.clang
              pkgs.cmake
              pkgs.lld
              pkgs.nodejs
              pkgs.python3
              pkgs.llvm
              pkgs.sccache
            ]
            ++ pkgs.lib.optionals pkgs.stdenv.hostPlatform.isLinux [
              pkgs.gobject-introspection
              pkgs.xvfb
            ];
            buildInputs =
              pkgs.lib.optionals pkgs.stdenv.hostPlatform.isLinux linuxLibraries
              ++ pkgs.lib.optionals pkgs.stdenv.hostPlatform.isDarwin [ pkgs.libiconv ];

            RUST_SRC_PATH = "${toolchain}/lib/rustlib/src/rust/library";
            LIBCLANG_PATH = "${pkgs.libclang.lib}/lib";
            # What a printed lesson is set in (crates/press).
            LECTIO_PRINT_FONTS = "${pkgs.geist-font}/share/fonts:${pkgs.source-han-sans}/share/fonts";
            # The fonts of CI machines are not those of a desktop. scripts/ci.sh sees only these.
            LECTIO_CI_FONTS = pkgs.writeText "fonts.conf" ''
              <?xml version="1.0"?>
              <!DOCTYPE fontconfig SYSTEM "urn:fontconfig:fonts.dtd">
              <fontconfig>
                <dir>${pkgs.source-han-sans}/share/fonts</dir>
                <cachedir prefix="xdg">fontconfig</cachedir>
              </fontconfig>
            '';
            shellHook = ''
              # Cache compiled Rust artifacts across workspaces (root + apps/reader/.nsh/rust).
              export RUSTC_WRAPPER="''${RUSTC_WRAPPER:-${pkgs.sccache}/bin/sccache}"
              export SCCACHE_CACHE_SIZE="''${SCCACHE_CACHE_SIZE:-40G}"
            ''
            + pkgs.lib.optionalString pkgs.stdenv.hostPlatform.isLinux ''
              export XDG_DATA_DIRS="${pkgs.gtk4}/share:${pkgs.gsettings-desktop-schemas}/share/gsettings-schemas/${pkgs.gsettings-desktop-schemas.name}''${XDG_DATA_DIRS:+:$XDG_DATA_DIRS}"
              # WebKitGTK 6.0 relies on GIO TLS modules from glib-networking for HTTPS.
              export GIO_EXTRA_MODULES="${pkgs.glib-networking}/lib/gio/modules''${GIO_EXTRA_MODULES:+:$GIO_EXTRA_MODULES}"
              # Use lld for much faster Linux incremental linking while keeping Nix's
              # wrapped `cc` so all Nix library rpaths (GTK4, OpenSSL, etc.) are preserved.
              export CARGO_TARGET_X86_64_UNKNOWN_LINUX_GNU_RUSTFLAGS="-C link-arg=-fuse-ld=lld"
            '';
          };
        }
      );
      # Programs that run on any Linux, for the npm package. See scripts/build-sdk.sh.
      release =
        let
          pkgs = nixpkgs.legacyPackages.x86_64-linux;
          rust = fenix.packages.x86_64-linux;
          cc = pkgs.pkgsCross.musl64.stdenv.cc;
          linker = "${cc}/bin/${cc.targetPrefix}cc";
        in
        pkgs.mkShell {
          nativeBuildInputs = [ pkgs.rustPlatform.bindgenHook ];
          packages = [
            (rust.combine [
              rust.stable.cargo
              rust.stable.rustc
              rust.stable.rust-std
              rust.targets.x86_64-unknown-linux-musl.stable.rust-std
            ])
            pkgs.nodejs
            pkgs.cmake
          ];
          CARGO_BUILD_TARGET = "x86_64-unknown-linux-musl";
          CARGO_TARGET_X86_64_UNKNOWN_LINUX_MUSL_LINKER = linker;
          CC_x86_64_unknown_linux_musl = linker;
          AR_x86_64_unknown_linux_musl = "${cc.bintools.bintools}/bin/${cc.targetPrefix}ar";
        };
    in
    {
      devShells = forAllSystems (
        system:
        {
          default = environments.${system}.shell;
        }
        // nixpkgs.lib.optionalAttrs (system == "x86_64-linux") {
          inherit release;
          # What scripts/linux/release.sh tries the packages with.
          package = environments.${system}.shell.overrideAttrs (old: {
            nativeBuildInputs = old.nativeBuildInputs ++ (with nixpkgs.legacyPackages.${system}; [
              bubblewrap
              imagemagick
              patchelf
              squashfsTools
              xdotool
            ]);
            # What an AppImage starts with. It is static, and runs on any Linux.
            LECTIO_APPIMAGE =
              let
                pkgs = nixpkgs.legacyPackages.${system};
              in
              pkgs.linkFarm "appimage-runtime" {
                runtime = pkgs.fetchurl {
                  url = "https://github.com/AppImage/type2-runtime/releases/download/20251108/runtime-x86_64";
                  sha256 = "2fca8b443c92510f1483a883f60061ad09b46b978b2631c807cd873a47ec260d";
                };
                LICENSE = pkgs.fetchurl {
                  url = "https://raw.githubusercontent.com/AppImage/type2-runtime/20251108/LICENSE";
                  sha256 = "aa154fc9070614bbe7921f89db11efd1dba7a1f3a41685958110e2230f9c0ca1";
                };
              };
          });
        }
      );
      packages = forAllSystems (system: {
        inherit (environments.${system}) nsh;
        default = environments.${system}.nsh;
        # What a PDF is set in, small enough to go along with the app. Source Han Sans may not
        # be cut down under its own name, so it is Noto, which has the same shapes.
        print-fonts =
          let
            pkgs = nixpkgs.legacyPackages.${system};
          in
          pkgs.runCommand "lectio-print-fonts" { nativeBuildInputs = [ pkgs.harfbuzz.dev ]; } ''
            mkdir "$out"
            cp ${pkgs.geist-font}/share/fonts/opentype/Geist{,Mono}-{Regular,Medium,SemiBold,Bold}.otf "$out"
            for weight in Regular Bold; do
              hb-subset ${pkgs.noto-fonts-cjk-sans-static}/share/fonts/opentype/noto-cjk/NotoSansCJK-$weight.ttc \
                --face-index=2 --output-file="$out/NotoSansCJKsc-$weight.otf" \
                --unicodes=0020-2FFF,3000-30FF,3200-33FF,4E00-9FFF,FE30-FE4F,FF00-FFEF \
                --layout-features-='*' --layout-features+=kern,halt,palt,chws
              # Cut down like this, glyphs past 32767 come out as empty boxes in the PDF.
              test "$(hb-info --show-glyph-count "$out/NotoSansCJKsc-$weight.otf" | tr -dc 0-9)" -lt 32768
            done
          '';
      });
      formatter = forAllSystems (system: nixpkgs.legacyPackages.${system}.nixfmt);
    };
}
