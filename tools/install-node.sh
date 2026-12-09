#!/usr/bin/env bash
# Installs nvm and the Node the portal needs, the version that .nvmrc names,
# in your home folder.
#
# Usage: bash tools/install-node.sh
#
# - Needs no sudo. Everything goes under ~/.nvm.
# - Leaves the system's Node (/usr/bin/node) alone.
# - nvm's installer adds a few lines to ~/.bashrc so new terminals find it.
# - Safe to run again: it skips what is already there.

set -eo pipefail

NVM_VERSION="v0.41.0"
NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
export NVM_DIR

step() { printf '\n== %s\n' "$1"; }
fail() { printf '\nFAILED: %s\n' "$1" >&2; exit 1; }

command -v curl >/dev/null || fail "curl is not installed"

# The Node the portal needs, from .nvmrc at the top of the repository.
nvmrc="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)/.nvmrc"
[ -f "$nvmrc" ] || fail "no .nvmrc at $nvmrc"
node_version="$(tr -d '[:space:]' < "$nvmrc")"
[ -n "$node_version" ] || fail "$nvmrc names no version"

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

step "nvm"
if [ -s "$NVM_DIR/nvm.sh" ]; then
  echo "already installed in $NVM_DIR"
else
  curl -fsSL -o "$work/install.sh" \
    "https://raw.githubusercontent.com/nvm-sh/nvm/${NVM_VERSION}/install.sh" \
    || fail "could not download the nvm installer"
  bash "$work/install.sh" || fail "the nvm installer reported an error"
fi

# --no-use: loaded in a folder whose .nvmrc names a Node not installed yet,
# such as the clone, nvm.sh would return 3.
# shellcheck disable=SC1091
. "$NVM_DIR/nvm.sh" --no-use || fail "could not load nvm"

step "Node $node_version (from .nvmrc)"
nvm install "$node_version" || fail "nvm could not install Node $node_version"
nvm alias default "$node_version" >/dev/null

step "Checks"
node_path="$(command -v node)"
echo "node: $(node --version) at $node_path"
echo "npm:  $(npm --version)"

case "$node_path" in
  "$NVM_DIR"/*) ;;
  *) fail "node still resolves to $node_path, not to nvm's copy" ;;
esac

printf 'const n: number = 2;\nconsole.log("TypeScript runs directly:", n === 2);\n' > "$work/probe.ts"
node "$work/probe.ts" || fail "this Node cannot run TypeScript files directly"

node -e "require('node:sqlite'); console.log('Built-in SQLite: true')" 2>/dev/null \
  || fail "this Node has no built-in SQLite module"

step "Done"
echo "Open a new terminal (or run: source ~/.bashrc) so that 'node' is the new one."
