# Builds a zip to share the game: the newest release (renamed HexIsles.html), the player guide
# (share/README.txt) and the full source code (every committed file except old releases).
# usage: python3 scripts/make-share-zip.py <output.zip>
import json
import subprocess
import sys
import zipfile
from pathlib import Path

root = Path(__file__).resolve().parent.parent
out = Path(sys.argv[1])
version = json.loads((root / "package.json").read_text())["gameVersion"]
game = root / "releases" / f"HexIsles.Ver{version}.html"
if not game.exists():
    sys.exit(f"{game} not found: build it first (npm run build)")
top = f"HexIsles-Ver{version}"

files = subprocess.run(["git", "ls-files"], cwd=root, capture_output=True, text=True, check=True).stdout.split()
with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    z.write(game, f"{top}/HexIsles.html")
    # Windows line endings so the guide reads well in Notepad
    guide = (root / "share" / "README.txt").read_text().replace("\r\n", "\n").replace("\n", "\r\n")
    z.writestr(f"{top}/README.txt", guide)
    for f in files:
        if f.startswith("releases/") or f == "CLAUDE.md":
            continue  # old versions are large; CLAUDE.md is a note for the AI assistant
        z.write(root / f, f"{top}/Source code/{f}")
print(f"wrote {out} ({out.stat().st_size // 1024} KB) with {len(files)} source files + game + guide")
