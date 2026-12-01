#!/usr/bin/env bash
# What `npm run tauri:build` runs: the bundles of Tauri, and on Linux the
# flatpak too, because the flatpak packs the same build and is installed
# from the local repository when it is done.
#
# The arguments go to tauri, so `npm run tauri:build -- --bundles deb`
# keeps working. The flatpak step is left out on the other platforms, when
# flatpak-builder is not installed, and when the caller brings its own
# flatpak step: build-release.sh passes what it wants in
# MD_READER_FLATPAK_ARGS rather than running it a second time.
#
# Usage: tools/tauri-build.sh [tauri build arguments]
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

"$ROOT/node_modules/.bin/tauri" build --no-sign "$@"

if [ "$(uname -s)" != Linux ]; then
  exit 0
fi
if [ -n "${MD_READER_SKIP_FLATPAK:-}" ]; then
  exit 0
fi
if ! command -v flatpak-builder > /dev/null; then
  echo "==> the flatpak is skipped: flatpak-builder is not installed"
  exit 0
fi

# The flatpak packs the Debian package of this build. When the deb was
# among the bundles tauri just made, it is handed over instead of built a
# second time; an empty list means the targets of tauri.conf.json, which
# include the deb.
deb_ready=no
bundles=""
prev=""
for arg in "$@"; do
  case "$prev" in
    --bundles | -b) bundles="$arg" ;;
  esac
  case "$arg" in
    --bundles=* | -b=*) bundles="${arg#*=}" ;;
  esac
  prev="$arg"
done
case "$bundles" in
  "" | *deb* | *all*) deb_ready=yes ;;
esac
if [ "$deb_ready" = yes ]; then
  compgen -G "$ROOT/src-tauri/target/release/bundle/deb/*.deb" > /dev/null \
    && cp -f "$ROOT"/src-tauri/target/release/bundle/deb/*.deb "$ROOT/flatpak/md-reader.deb" \
    && export MD_READER_DEB_READY=1
fi

echo "==> building the flatpak"
"$ROOT/tools/build-flatpak.sh" ${MD_READER_FLATPAK_ARGS:-}
