#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BUNDLE_DIR="$ROOT/src-tauri/target/release/bundle/pacman"
DIST_DIR="$ROOT/dist"

if ! command -v makepkg >/dev/null 2>&1; then
  echo "makepkg não encontrado. Instale o pacote base-devel no Arch Linux." >&2
  exit 1
fi

if [[ ! -f "$BUNDLE_DIR/PKGBUILD" ]]; then
  echo "PKGBUILD não encontrado. Execute primeiro: npm run build:linux" >&2
  exit 1
fi

mkdir -p "$DIST_DIR"

(
  cd "$BUNDLE_DIR"
  PKGDEST="$DIST_DIR" makepkg --force --cleanbuild --noconfirm
)

shopt -s nullglob
packages=("$DIST_DIR"/*.pkg.tar.zst)

if (( ${#packages[@]} == 0 )); then
  echo "O makepkg terminou sem gerar um pacote .pkg.tar.zst." >&2
  exit 1
fi

printf 'Pacote gerado: %s\n' "${packages[0]}"
