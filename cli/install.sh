#!/bin/sh
# ============================================================
# mrdesign installer - copies the zero-dependency CLI into a
# bin folder on your PATH. Requires Node 18+ (no npm needed).
#
#   curl -fsSL https://raw.githubusercontent.com/mrshah-xo/mrdesign.md/main/cli/install.sh | sh
#
# Override the destination with MRDESIGN_DIR:
#   MRDESIGN_DIR=/usr/local/bin curl -fsSL ... | sh
# ============================================================
set -e

REPO="mrshah-xo/mrdesign.md"
BRANCH="main"
DEST="${MRDESIGN_DIR:-$HOME/.local/bin}"

mkdir -p "$DEST"
curl -fsSL "https://raw.githubusercontent.com/$REPO/$BRANCH/cli/index.js" -o "$DEST/mrdesign"
chmod +x "$DEST/mrdesign"

echo "installed mrdesign -> $DEST/mrdesign"

case ":$PATH:" in
  *":$DEST:"*) ;;
  *) echo "note: add $DEST to your PATH to run 'mrdesign' from anywhere" ;;
esac

if command -v node >/dev/null 2>&1; then
  "$DEST/mrdesign" --version
else
  echo "warning: node was not found - mrdesign needs Node 18 or newer (https://nodejs.org)"
fi
