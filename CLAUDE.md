# Hex Isles — working agreements

- **All work lives in this repository** (`ZAEnglingw-create/hex-isles`). Change files here, never in a separate folder.
- **Versioned releases:** every build the user receives is saved as `releases/HexIsles.VerN.html`. Bump `gameVersion` in `package.json` for each new version, add a `CHANGELOG.md` entry, and **keep only the five newest release files** in `releases/` (the user's choice, Ver19): `git rm` older ones when releasing. Removed versions stay in the git history and can be restored.
- **Push every version to GitHub** (`main` branch) once it is built, tested and committed. The user has no other copy.
- Before releasing: `npx tsc -p .`, `npx vitest run`, a bot simulation sanity check (`npx tsx sim/simulate.ts classic 60 hard,medium,easy`), and a browser playthrough of the built file.
- Rules questions: follow `docs/rules-reference.md` (verified against the official rulebooks). Use original name and artwork only (no "Catan" branding).
- Read `README.md`, `CHANGELOG.md` and `docs/` for the design, AI results and the roadmap. **Start with `docs/next-steps.md`**: it says where work stopped (Ver22 released: Greater Catan scenario (src/scenarios/greaterCatan.ts); Ver21: undo of building moves (src/engine/undo.ts); Ver20: pieces-left badges, ships along edges, Exit button; Ver19: darkened robber/pirate tiles; Ver18: bigger number discs; Ver17: campaign, two dice engines, flat tiles; online server in server/, hosting guide in docs/hosting.md).
