# Handoff

Date: 2026-12-05

## Done

- S1-02 to S1-08, and S1-12 with them: the record is complete, all under `src/record/`.
  `npm test` passes with 222 tests.
- The kinds of event, the id of a work item and every rule settled while building are in
  `docs/design/records.md` and `docs/design/session-exchange.md`.
- The developer's model is the lead's call, by a rule in `docs/build/guidelines.md`.
  Commit messages end with a `Developer:` line.

## Left

- **Next:** S1-09, the REST addresses. Ask the human before starting. By the rule it goes
  to a developer on Opus, as does S1-10.
- S1-09 must check that the item in an address belongs to the project in it. `Claims`
  takes the project from the item's id, so `AP`'s session 1 could act as `XY`'s.
- S1-09 decides which calls record a sign of life. `SignsOfLife.record` goes first on
  every call for a session: it is what gives a dead session its claim back.
- S1-C2 needs a next session, and S1-C4 needs 30 real minutes of silence.
- The `reviewer` has never run. Its first use is the end of slice 1. Look again at code
  intelligence for the agents then.
- `main` was pushed on 2026-12-05, this handoff included, because the human asked. Push
  only when asked.

## Learned

- Sonnet built all seven items. Two went a second round, both for gaps in the lead's own
  tests. Read the developer's "did not fit" list: it named real gaps twice.
- The lead's tests add events straight to the log to set a state up, for sessions never
  opened too. So every reading works from the events alone.
- A change to what a value holds breaks older tests that compare whole values. Search the
  tests for it before briefing.
- Every read replays all of a project's events. It is fast now. Look at it again when
  slice 2 adds telemetry events.
- Biome's rules against `null` and unawaited promises are off. Reading the diff has to
  catch both.
