#!/bin/sh
# Removes the orna that https://ornadoc.com/install.sh installed:
#   curl -fsSL https://ornadoc.com/uninstall.sh | sh
# If you installed to another folder, name it:
#   curl -fsSL https://ornadoc.com/uninstall.sh | ORNA_INSTALL_DIR="$HOME/.local/bin" sh
# Your documents, plugins and settings stay.
set -eu

main() {
  dir="${ORNA_INSTALL_DIR:-/usr/local/bin}"
  dir="${dir%/}"
  if [ -e "$dir/orna" ]; then
    sudo=
    if [ ! -w "$dir" ] && [ "$(id -u)" -ne 0 ]; then
      echo "Removing $dir/orna needs your password"
      sudo=sudo
    fi
    $sudo rm -f "$dir/orna"
    echo "Removed $dir/orna"
  else
    echo "There is no orna in $dir"
  fi

  found="$(command -v orna || true)"
  if [ -n "$found" ] && [ "$found" != "$dir/orna" ]; then
    echo "Another orna is still installed, not by this script: $found"
  fi

  if [ "$(uname -s)" = Darwin ]; then
    config="$HOME/Library/Application Support/orna" cache="$HOME/Library/Caches/orna"
  else
    config="${XDG_CONFIG_HOME:-$HOME/.config}/orna" cache="${XDG_CACHE_HOME:-$HOME/.cache}/orna"
  fi
  for data in "$config" "$cache"; do
    [ -d "$data" ] || continue
    if [ "$data" = "$config" ]; then what="Your plugins, also used by the Ornadoc Viewer, are"; else what="The build cache is"; fi
    echo "$what still in $data. To delete it:"
    echo "  rm -r \"$data\""
  done
}

main
