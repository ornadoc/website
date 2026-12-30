#!/bin/sh
# Installs orna, the Ornadoc program, on Linux and macOS, or updates it:
#   curl -fsSL https://ornadoc.com/install.sh | sh
# It goes to /usr/local/bin, with sudo if needed. For another folder, without sudo:
#   curl -fsSL https://ornadoc.com/install.sh | ORNA_INSTALL_DIR="$HOME/.local/bin" sh
# Remove it again with https://ornadoc.com/uninstall.sh
set -eu

releases=https://github.com/ornadoc/ornadoc/releases/latest/download

fail() {
  echo "orna was not installed: $*" >&2
  exit 1
}

fetch() { # url file
  if command -v curl >/dev/null 2>&1; then
    curl -fsSL "$1" -o "$2"
  elif command -v wget >/dev/null 2>&1; then
    wget -qO "$2" "$1"
  else
    fail "it needs curl or wget"
  fi || fail "could not download $1"
}

sha256() { # file
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$1"
  elif command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$1"
  else
    fail "it needs sha256sum or shasum, to check the download"
  fi | cut -d ' ' -f 1
}

# In a function called on the last line, so a download that is cut off runs nothing.
main() {
  case "$(uname -s)" in
    Linux) os=linux ;;
    Darwin) os=darwin ;;
    *) fail "this script is for Linux and macOS. On Windows, see https://ornadoc.com/docs/getting-started/" ;;
  esac
  case "$(uname -m)" in
    x86_64 | amd64) arch=amd64 ;;
    arm64 | aarch64) arch=arm64 ;;
    *) fail "there is no download for $(uname -m) processors" ;;
  esac
  dir="${ORNA_INSTALL_DIR:-/usr/local/bin}"
  dir="${dir%/}"
  archive="orna_${os}_${arch}.tar.gz"

  tmp="$(mktemp -d)"
  trap 'rm -rf "$tmp"' EXIT
  trap 'exit 1' HUP INT TERM
  echo "Downloading $archive"
  fetch "$releases/$archive" "$tmp/$archive"
  fetch "$releases/checksums.txt" "$tmp/checksums.txt"
  want="$(awk -v name="$archive" '$2 == name { print $1 }' "$tmp/checksums.txt")"
  got="$(sha256 "$tmp/$archive")"
  [ -n "$want" ] && [ "$got" = "$want" ] || fail "the checksum of $archive is wrong. Try again in a minute"
  tar -xzf "$tmp/$archive" -C "$tmp"

  sudo=
  if ! mkdir -p "$dir" 2>/dev/null || [ ! -w "$dir" ]; then
    [ "$(id -u)" -ne 0 ] || fail "cannot write to $dir"
    command -v sudo >/dev/null 2>&1 || fail "cannot write to $dir. Choose another folder with ORNA_INSTALL_DIR"
    echo "Installing to $dir needs your password"
    sudo=sudo
  fi
  # Copied next to the old one, then swapped in: writing over a program that is running fails.
  $sudo mkdir -p "$dir"
  $sudo cp "$tmp"/orna_*/orna "$dir/.orna.new"
  $sudo chmod 755 "$dir/.orna.new"
  version="$("$dir/.orna.new" version)" || { $sudo rm -f "$dir/.orna.new"; fail "the downloaded program does not run on this computer"; }
  $sudo mv -f "$dir/.orna.new" "$dir/orna"
  echo "Installed $version in $dir"

  found="$(command -v orna || true)"
  if [ -z "$found" ]; then
    echo "$dir is not on your PATH. Add this line to your shell's settings (~/.bashrc or ~/.zshrc), then open a new terminal:"
    echo "  export PATH=\"$dir:\$PATH\""
  elif [ "$found" != "$dir/orna" ]; then
    echo "Your terminal uses another orna first: $found. Remove that one to use this."
  else
    echo "Try it: orna new hello && orna preview hello.orna"
  fi
}

main
