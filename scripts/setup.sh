#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
tools="$(pwd)/.accountable-tools"
version="$(cat .node-version)"
export PATH="$tools/node/bin:$tools:$PATH"

if [ "${1:-}" = "--start" ]; then
  exec npm run dev
fi

mkdir -p "$tools"
if ! command -v node >/dev/null 2>&1 || [ "$(node -p 'process.versions.node.split(".")[0]')" != 24 ]; then
  case "$(uname -s)" in
    Darwin) platform=darwin ;;
    Linux) platform=linux ;;
    *) printf '%s\n' 'Use the setup command for your operating system.' >&2; exit 1 ;;
  esac
  case "$(uname -m)" in
    x86_64) arch=x64 ;;
    arm64|aarch64) arch=arm64 ;;
    *) printf '%s\n' 'The installer supports x64 and arm64.' >&2; exit 1 ;;
  esac
  archive="node-v$version-$platform-$arch.tar.gz"
  curl -fsSL "https://nodejs.org/dist/v$version/$archive" -o "$tools/$archive"
  mkdir -p "$tools/node"
  tar -xzf "$tools/$archive" --strip-components=1 -C "$tools/node"
  rm "$tools/$archive"
fi
if ! command -v uv >/dev/null 2>&1; then
  curl -fsSL https://astral.sh/uv/0.10.9/install.sh -o "$tools/install-uv.sh"
  UV_UNMANAGED_INSTALL="$tools" sh "$tools/install-uv.sh"
fi
uv python install 3.12
if [ -f uv.lock ]; then uv sync --locked; else uv sync; fi
if [ -f package-lock.json ]; then
  npm ci --no-audit --no-fund
else
  npm install --no-audit --no-fund
fi
exec npm run dev
