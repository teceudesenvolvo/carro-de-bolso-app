#!/usr/bin/env bash
set -euo pipefail

# Expo CLI searches for CocoaPods and Homebrew by executable name. GUI-launched
# terminals and IDEs may inherit a reduced PATH, so add common macOS locations
# and prefer the CocoaPods shim managed by rbenv over legacy system wrappers.
for bin_dir in /opt/homebrew/bin /opt/homebrew/sbin /usr/local/bin /usr/local/sbin; do
  if [[ -d "$bin_dir" ]]; then
    PATH="$bin_dir:$PATH"
  fi
done

if [[ -d "$HOME/.rbenv/shims" ]]; then
  PATH="$HOME/.rbenv/shims:$HOME/.rbenv/bin:$PATH"
fi

export PATH

if ! command -v brew >/dev/null 2>&1; then
  echo "Homebrew não foi encontrado. Instale-o em https://brew.sh/ e tente novamente." >&2
  exit 1
fi

if ! command -v pod >/dev/null 2>&1; then
  echo "CocoaPods não foi encontrado. Instale-o com: gem install cocoapods --no-document" >&2
  exit 1
fi

exec npx expo run:ios "$@"
