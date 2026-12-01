#!/usr/bin/env bash
# Builds the Flatpak, puts it into the local repository, and installs it.
#
# Nothing here is done by hand: the runtimes are pulled in from Flathub when
# they are missing, the build is exported into .flatpak-repo on the branch
# "main" (flatpak-builder would otherwise call it "master"), the repository is
# served as the remote "mdreader-origin", and the reader is installed or
# updated from it. The stale "master" copy that older builds left behind is
# removed on the way, so the update warnings about a ref that is not in the
# remote any more stop as well.
#
# Usage: tools/build-flatpak.sh [--from-source] [--no-install] [--bundle]
#
#   --from-source  build everything inside the sandbox, as Flathub does
#                  (flatpak/local.yml; slow: it needs the node and rust
#                  extensions of the SDK). The default is the fast path that
#                  the release workflow uses: the Debian package is built on
#                  this machine and the sandbox only packs it.
#   --no-install   build and export only; the reader is not installed.
#   --bundle       write the single .flatpak file into release/ as well.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
APP_ID="io.github.siamprimetech.mdreader"
BRANCH="main"
ORIGIN="mdreader-origin"
REPO="$ROOT/.flatpak-repo"
BUILD="$ROOT/.flatpak-build"
RUNTIMES=(org.gnome.Platform//50 org.gnome.Sdk//50)

cd "$ROOT"

MODE=deb
INSTALL=yes
BUNDLE=no
while [ $# -gt 0 ]; do
  case "$1" in
    --from-source) MODE=source ;;
    --no-install) INSTALL=no ;;
    --bundle) BUNDLE=yes ;;
    *)
      echo "unknown option: $1" >&2
      echo "usage: tools/build-flatpak.sh [--from-source] [--no-install] [--bundle]" >&2
      exit 1
      ;;
  esac
  shift
done

for tool in flatpak flatpak-builder; do
  if ! command -v "$tool" > /dev/null; then
    echo "$tool is not installed; install it with the package manager" >&2
    exit 1
  fi
done

# The runtime the reader runs on and the SDK it is built with. The remote is
# added to the user installation first, because the install below is --user.
if ! flatpak remote-info --user flathub "${RUNTIMES[0]}" > /dev/null 2>&1; then
  echo "==> adding the Flathub remote"
  flatpak remote-add --user --if-not-exists flathub \
    https://dl.flathub.org/repo/flathub.flatpakrepo
fi
for runtime in "${RUNTIMES[@]}"; do
  if ! flatpak info --user "$runtime" > /dev/null 2>&1; then
    echo "==> installing $runtime (this is a large download the first time)"
    flatpak install --user --assumeyes flathub "$runtime"
  fi
done

# The export creates the repository when it is not there, but not when a
# leftover of an interrupted build is in its place: then the export stops
# with "error: opening repo". A directory without the objects of a
# repository is such a leftover, and it is started over.
if [ -d "$REPO" ] && [ ! -d "$REPO/objects" ]; then
  echo "==> removing the broken repository at $REPO (leftover of an interrupted build)"
  rm -rf "$REPO"
fi

if [ "$MODE" = source ]; then
  MANIFEST=flatpak/local.yml
  # The SDK extensions that carry the front end and the shell toolchain.
  for extension in \
    org.freedesktop.Sdk.Extension.node22//25.08 \
    org.freedesktop.Sdk.Extension.rust-stable//25.08; do
    if ! flatpak info --user "$extension" > /dev/null 2>&1; then
      echo "==> installing $extension"
      flatpak install --user --assumeyes flathub "$extension"
    fi
  done
else
  if [ "${MD_READER_DEB_READY:-}" = 1 ] && [ -f flatpak/md-reader.deb ]; then
    echo "==> reusing the Debian package of the tauri build"
  else
    echo "==> building the Debian package"
    # beforeBuildCommand builds the front end, so this alone is enough.
    npm run tauri build -- -b deb
    cp -f src-tauri/target/release/bundle/deb/*.deb flatpak/md-reader.deb
  fi
  MANIFEST=flatpak/local-deb.yml
fi

echo "==> building the flatpak ($MANIFEST)"
flatpak-builder --user --force-clean --disable-updates \
  --default-branch="$BRANCH" \
  --repo="$REPO" "$BUILD" "$MANIFEST"

# The remote points at the repository the build just exported into. It is
# modified even when it exists, so a repository that moved is followed.
echo "==> publishing the repository as the remote $ORIGIN"
flatpak remote-add --user --if-not-exists --no-gpg-verify "$ORIGIN" "file://$REPO"
flatpak remote-modify --user --no-gpg-verify --url="file://$REPO" "$ORIGIN"

# Builds before the branch was named explicitly exported the reader as
# master. Such a copy has no ref in the repository any more, and every
# update says so; it is taken out when it came from this remote.
if flatpak info --user "$APP_ID//master" > /dev/null 2>&1; then
  if [ "$(flatpak info --user "$APP_ID//master" 2>/dev/null | awk '/^Origin:/ {print $2}')" = "$ORIGIN" ]; then
    echo "==> removing the stale master-branch copy"
    flatpak uninstall --user --assumeyes "$APP_ID//master"
  else
    echo "note: $APP_ID//master is installed from another remote and is left alone" >&2
  fi
fi

if [ "$INSTALL" = yes ]; then
  echo "==> installing $APP_ID//$BRANCH"
  flatpak install --user --assumeyes --or-update "$ORIGIN" "$APP_ID//$BRANCH"
  flatpak info --user "$APP_ID//$BRANCH"
fi

if [ "$BUNDLE" = yes ]; then
  VERSION="$(node -p "require('./src-tauri/tauri.conf.json').version")"
  FILE="release/Simple MD Reader_${VERSION}_amd64.flatpak"
  echo "==> writing $FILE"
  mkdir -p release
  flatpak build-bundle --arch=x86_64 "$REPO" "$FILE" "$APP_ID" "$BRANCH"
  ls -lh "$FILE"
fi
