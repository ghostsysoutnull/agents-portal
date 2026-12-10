---
name: handoff
description: Hand off at the end of a session. Records on the Agents Portal what was done, what is left and what was learned, marks the finished work items done, and ends the session.
---

# Handoff

Hand the work off to the next session. The next session starts with no memory of this
one: what you record here, and what is in the repository, is all it has.

## Steps

1. **Say the handoff has started:** call `handing_off` with your session's number, before
   anything else. The Activity page then shows the human that this session is handing
   off. Whatever it answers, go on.
2. **Leave the repository readable.** Commit finished work if this repository's rules let
   you. Whatever stays uncommitted goes into "left".
3. **Write the three sections** below, once, in the call of step 4. Each is at most
   1,000 characters; a longer one is refused, not cut. Seven entries of about 120
   characters stay inside that. Do not draft them in a file first or count them with a
   command: each further step reads your whole context again.
4. **Call `handoff`** with your session's number, `done`, `left` and `learned`, and:
   - `itemsDone`: the work items you finished and did not call `finish` on. Each is one
     your session claimed. A defect comes with its `cause`: the id of the work item that
     introduced the fault, or `unknown`.
   - `itemsLeft`: for each unfinished work item, its id and a `text` on where it stands.
     The portal keeps it as a note on the work item, so the session that claims it later
     reads it even when this handoff is no longer the last.

   When the repository has a sub-agent that ends a session, it gets all of this in place
   of the call, as the paragraph below the steps says.
5. **If the call is refused,** the line says what to fix. Fix it and call again: the
   session has not ended until the portal confirms. A section that is too long loses a
   whole entry, not a few words: one that is three characters over is refused again.
6. **Once the portal has confirmed the handoff, set your tab's title:** run
   `python3 .claude/skills/lead/tab-title.py N` with your session's number, from the top
   of the repository. Whatever it prints, and if the script is not there, go on.
7. **Tell the human** in two or three lines what was handed off.

**When the repository has a sub-agent that ends a session,** its description says so,
and what to give it. Do steps 1 to 3, then start it with everything step 4 names, in
place of the call: it makes the call and does step 6. Go on at step 7 with its report.
When it reports that it made no call, or that the call was refused, do with what it
names as the repository's rules say, then do steps 4 to 6 yourself.

The handoff ends the session. Work after it starts with `/lead`.

## The three sections

A human reads them on a page. Each is a list from its first line: one entry on each
line, each starting with `- `, each one or two sentences and at most about 120
characters. An entry starts with what it is about, then a colon.

| Section | Its entries |
| --- | --- |
| `done` | One for each work item finished: its id, what it is in a few words, a colon, and what is so now. Then one for anything done outside a work item. |
| `left` | The first is `- Next:` with the work item to take next, its id and what it is. Then one for each work item left unfinished: its id, what it is, and where it stands in a few words. Then one for anything else that is open: a failing test, changes not committed, commits not pushed. |
| `learned` | One for each thing the next session needs and could not find quickly. |

- **A section with nothing to say is `- Nothing.`** It is not sent empty.
- **An id never stands alone:** "AP-21, the Item page", not "AP-21".
- **A human's words first.** A path or a commit comes at the end of its entry.
- **`left` does not list the open work.** The portal has it, and the next briefing shows
  it.
- **The work item under `- Next:` is named once.** When it is also unfinished, where it
  stands is said in that entry, and it gets no second one.
- **Plain text:** no headings, no bold, no tables.

```
- AP-41, descriptions that stand alone: each of the 18 open work items says what it is.
- Filed: AP-47, the briefing prints an empty handoff section as nothing.
```

```
- Next: AP-40, the Activity page as a live dashboard. Its design comes first.
- AP-9, time without reports: the stretches are found, the pages do not show them yet.
- Not committed: the change to the Session page, in src/pages/.
```

## The note on an unfinished work item

The `text` of an entry of `itemsLeft` holds the detail, for whoever takes the work item
next. A note of one sentence is only that sentence. A longer one has a first line that
says where the work item stands, then these parts, each on its own line with its label
and a colon, after a blank line: `Done so far:`, `Next:`, `Watch out:`, `More:`. Only
`Next:` is always there. Several things under a label are a list.

```
The address is built and checked, and the page is not started.

Done so far:
- The address answers what the page shows.
- Its tests pass.

Next: the page's History section.

More: src/pages/item-view.ts.
```

The next briefing carries only the last handoff. Knowledge that should last belongs in
the repository's own docs: put it there, and end the entry in `learned` with where.
