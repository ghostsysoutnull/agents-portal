---
name: retrospective
description: Look back on the project's record on the Agents Portal and change how the agents work. Sorts the faults caught into kinds, judges the changes made before, and makes at most three new ones. Run it when the portal says a retrospective is due.
---

# Retrospective

The portal records every fault caught in a review or a check, and each defect with the
work item that caused it. A retrospective reads that record and changes how the agents
work, so that the same kinds of fault stop coming back. It is a work item of its own, so
its cost and time are on record too, and each change it makes is a commit the human can
read and undo.

The tool is `retrospective` of the `agents-portal` server. It takes `session` and an
`action`, with the action's fields. The answer of `start` and of `read` is the reading:
the retrospective's number and work item, the kinds of fault with their counts, the
suggestions with their states and figures, the defects that got a cause and the work
items finished since the last retrospective, each work item with its cost, working time
and findings, and the oldest findings under no kind.

## Before you start

- **This session must have taken the lead.** If it has not, run `/lead` first, and keep
  the session's number: every call below takes it as `session`.
- **Finish the work item this session holds first.** A start is a claim, and a new claim
  ends the one before. A retrospective runs between two work items. When that work is
  not done, run `/handoff` with a note on where it stands, and run the retrospective in
  the next session.
- **The human can say "not now".** Then do not start: the retrospective stays due.

## Steps

1. **Start:** call the tool with `action` set to `start`. The answer is the reading, and
   this session now holds the retrospective's work item. If it says another session
   holds the retrospective, stop and tell the human.
2. **When you took a retrospective over,** go on from where it stands:
   - Run `git log --oneline` and look for commits whose message starts with its work
     item's id: a change committed with no state set yet.
   - A suggestion of this retrospective that is `made`: put it into effect, with the
     commit if there is one, or set it to `withdrawn` with `why`.
   - The suggestions it made already count toward its three.
3. **Sort the findings under no kind,** until none is left:
   - The reading lists the oldest 200, each with its work item, its number, whether it is
     a fault or a rejected report, and its text, and the kinds there are.
   - Put each finding under the kind that says what went wrong. Use a kind there is
     before you make one.
   - Make a kind only when no kind fits: call the tool with `action` set to `kind`, a
     `name` and what `belongs` under it. The name says what went wrong, not where, in a
     few words with no full stop, such as "a rule with a gap". What belongs is one
     sentence.
   - Sort with `action` set to `sort` and `findings`: up to 200 entries, each with its
     `item`, its `number` and its `kind`. All of them are recorded, or none. The answer
     lists the next findings to sort.
   - While you sort, count for each kind the findings on the 10 newest work items in
     the list. Step 5 picks its kinds by this count.
   - When there are many, hand the sorting to a sub-agent. Give it the session's number,
     the kinds, the rules of this step written out in full, and ask it for the count of
     each kind on the 10 newest work items.
4. **Judge each suggestion in effect:** call the tool with `action` set to `read`. A
   suggestion in effect shows its commit and its figure, such as "2.0 for each work item
   before, 0.5 after, on 6 work items". For each one:
   - **Fewer than 5 work items after it:** leave it in effect.
   - **No work item before:** there is nothing to set the figure against. Leave it in
     effect and tell the human, who chooses.
   - **Helped,** when the figure after is lower than before: call the tool with `action`
     set to `state`, `suggestion` set to its number, `state` set to `helped`, and `why`,
     one line that names the figure.
   - **Withdrawn,** when it is not lower: first undo its change with
     `git revert --no-commit <commit>`, the commit its line shows, then `git commit -m`
     with a message that starts with the retrospective's work item id. When the revert
     meets a later change to the same lines, undo the change by hand instead. Then set
     its state to `withdrawn` with `why`.
   - **A helped suggestion** stays in the reading with its figure, which keeps counting.
     When the figure after has come back to that before, withdraw it the same way.
   - The retrospective that put a suggestion into effect does not judge it: the portal
     refuses.
5. **Suggest, at most three times in all,** with `action` set to `suggest`, a `text` and a
   `kind`:
   - Each suggestion is about one kind: one with the most findings on the newest work
     items, by the count of step 3, and not one that a suggestion in effect is about
     already. With no count from step 3, use the counts of the kinds in the reading.
   - Each is a change to a file that an agent reads when it starts its work: this
     repository's `CLAUDE.md`, a skill, a sub-agent's definition, or a doc they point to.
   - Changing or removing a rule comes before adding one, so that the rules do not pile
     up.
   - The text is one sentence that names the change, not the fault.
   - Never a suggestion about which model or effort to use: that choice is the human's.
6. **Put each suggestion into effect:** change the file, commit with the retrospective's
   work item id at the start of the message, push if this repository's rules say so, then
   call the tool with `action` set to `state`, `suggestion` set to its number, `state` set
   to `in-effect`, and `commit`,
   the commit's full id of 40 characters, from `git rev-parse HEAD`.
7. **Close** with the tool `finish`, not an action of `retrospective`, and a closing
   note in the usual shape: what changed in how the agents work; under `Done:` the kinds
   made, the findings sorted, and the suggestions judged and made; under `Checked:` the
   figures you judged by, and what the work items finished since the last
   retrospective cost and took, from the first line of that section; under `More:` the
   commits. The note is the retrospective's
   summary.
8. **Tell the human in a few lines** what was suggested and changed, and what was judged.

## What you write

Every text follows the shapes of `/lead`, "What you write on the portal": plain text, a
human's words first, and an id never alone.
