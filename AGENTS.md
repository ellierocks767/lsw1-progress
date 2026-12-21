# Project constraints

## Commands

Run from the repo root. Routes live in `app/`, shared logic in `lib/` and tests in `tests/`.

- Install locked dependencies with `npm ci --prefer-offline`.
- Type-check with `npm run typecheck` and lint with `npm run lint`.
- Run one test file with `npm exec -- tsx --test tests/schema.test.ts`.
- Build with `npm run build`. Run the full CI sequence with `npm run check`.
- Check UI changes in a browser with `agent-browser` (the computer-use skill) against `npm run dev`; it runs on a hidden desktop. Look at the rendered page before calling a visual change done.

The decomp repository owns the public dataset schema and successful-build publication. Keep `lib/schema.ts` compatible with its `tools/export_progress.py`; reject unknown schema versions.

Do not ship retail binaries, instructions, disassembly, compiler tools or experiment logs. `data/seed.json` contains allowlisted statistics only. Never describe its unrecorded revision as a verified build.

Objdiff scores do not establish strict verification or promotion. Preserve that distinction in labels and tests. Missing sweep results are unavailable, not zero candidates.

Use the checks and Vercel setup in [README.md](README.md). Main changes go through a PR after the initial repository bootstrap.
