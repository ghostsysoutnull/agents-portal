# Handoff

Date: 2026-12-04

## Done

- S1-00: `npm test` checks the types, runs Biome's check, then runs the tests.
- `@types/node` is a third development-only dependency. The human agreed, and the build
  plan says so.
- S1-01: the event log, in `src/record/`. The lead wrote the tests first, in
  `test/record/event-log.test.ts`. `npm test` passes with 12 tests.
- The `developer` sub-agent ran twice and both runs were good. Three rules from those
  runs are now in its definition: how to apply Biome's fixes, and two on times.

## Left

- **Next:** S1-02, state worked out from the log. Ask the human before starting.
- S1-02 names the kinds of event. `kind` is plain text until then. Show the human the
  list, and get it agreed, before the developer starts.
- S1-09 serves events "from a given time". Times are stored as text with nine digits of
  a second, so comparing the text is enough.
- **Decided:** no code intelligence for the agents now. Look again at the end of slice
  1. S1-01 took the developer one round of `npm test`.
- The `reviewer` sub-agent has never run. Its first use is the end of slice 1.
- **`main` was pushed to `origin`** on 2026-12-04, because the human asked. One handoff
  commit came after it. Push only when asked.

## Learned

- The lead's choices in S1-01, which the design left open: times are `Temporal.Instant`;
  the table is named `event`; the database itself refuses to change, remove or replace an
  event. The tests state each one.
- Biome also formats `.md` files. Its configuration keeps it to `.ts` and `.json`, and
  out of `.claude/`, `docs/`, `data/` and `node_modules/`. Keep it so.
- Biome's rules against `null` and against a promise nobody awaits are in its nursery
  group, which is off. Reading the diff has to catch both.
- TypeScript 7 has no `tsserver`. Its own language server is `tsc --lsp --stdio`, and it
  answered when tested. The official `typescript-lsp` plugin rests on TypeScript 6.
- Read the developer's diff for what its report leaves out. `skipLibCheck` was one.
