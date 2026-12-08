import assert from "node:assert/strict";
import { test } from "node:test";
import type { ActivityEntry } from "../../src/pages/activity-answer.ts";
import { TelegramLines } from "../../src/telegram/telegram-lines.ts";

const AT = "2026-12-04T12:01:00Z";

const lines = new TelegramLines("AP");

function claim(item: string, itemTitle: string): ActivityEntry {
	return { at: AT, what: "item-claimed", session: 56, item, itemTitle };
}

const KINDS: ReadonlyArray<readonly [ActivityEntry, string, string]> = [
	[{ at: AT, what: "session-took-lead", session: 56 }, "👋", "took the lead"],
	[{ at: AT, what: "session-handed-off", session: 56 }, "🏁", "handed off"],
	[{ at: AT, what: "session-found-dead", session: 56 }, "⚠️", "was found dead"],
	[{ at: AT, what: "session-came-back", session: 56 }, "↩️", "came back"],
	[claim("AP-7", "The title"), "▶️", "claimed AP-7 (The title)"],
	[
		{
			at: AT,
			what: "item-finished",
			session: 56,
			item: "AP-7",
			itemTitle: "T",
		},
		"✅",
		"finished AP-7 (T)",
	],
	[
		{ at: AT, what: "defect-filed", session: 56, item: "AP-7", itemTitle: "T" },
		"🐞",
		"filed the defect AP-7 (T)",
	],
	[
		{
			at: AT,
			what: "push-recorded",
			count: 3,
			branches: [{ name: "main", remote: "origin" }],
		},
		"⬆️",
		"3 commits were pushed to origin/main",
	],
] as never;

for (const [entry, mark, sentence] of KINDS) {
	test(`${entry.what}: the line starts with ${mark} and says what the feed says`, () => {
		const written = lines.write(entry, undefined);

		assert.equal(written.lines.text, `${mark} ${sentence}`);
	});
}

test("who is the session's text with a capital, and nobody for a push", () => {
	const push: ActivityEntry = {
		at: AT,
		what: "push-recorded",
		count: 1,
		branches: [{ name: "main" }],
	};

	assert.equal(lines.write(claim("AP-7", "T"), undefined).who, "Session 56");
	assert.equal(lines.write(push, undefined).who, "");
});

test("an entry with no session is by an API caller", () => {
	const filed: ActivityEntry = {
		at: AT,
		what: "defect-filed",
		item: "AP-7",
		itemTitle: "T",
	};

	assert.equal(lines.write(filed, undefined).who, "An API caller");
});

test("the work item's id is in monospace, and the title is not", () => {
	const { lines: line } = lines.write(claim("AP-7", "The title"), undefined);

	assert.deepEqual(line.entities, [
		{ type: "code", offset: line.text.indexOf("AP-7"), length: 4 },
	]);
	assert.equal(line.text.slice(line.entities[0]?.offset), "AP-7 (The title)");
});

test("a line that names no work item has no style", () => {
	const { lines: line } = lines.write(
		{ at: AT, what: "session-took-lead", session: 56 },
		undefined,
	);

	assert.deepEqual(line.entities, []);
});

test("the offset of the id counts the mark in UTF-16 units", () => {
	const { lines: line } = lines.write(claim("AP-7", "T"), undefined);

	assert.equal(line.entities[0]?.offset, "▶️ claimed ".length);
	assert.equal(line.entities[0]?.offset, 11);
});

test("a title of 400 characters cuts the sentence to 300, and the id stays in monospace inside it", () => {
	const { lines: line } = lines.write(
		claim("AP-7", "t".repeat(400)),
		undefined,
	);

	assert.equal(Array.from(line.text.slice("▶️ ".length)).length, 300);
	assert.ok(line.text.endsWith("…"));
	assert.equal(line.entities.length, 1);
});

test("a finish has its closing note under it in a quote that opens on a tap", () => {
	const finish: ActivityEntry = {
		at: AT,
		what: "item-finished",
		session: 56,
		item: "AP-7",
		itemTitle: "T",
	};
	const note: ActivityEntry = {
		at: AT,
		what: "note-added",
		session: 56,
		item: "AP-7",
		text: "- First words.\nMore.",
	};

	const { lines: line } = lines.write(finish, note);

	assert.equal(line.text, "✅ finished AP-7 (T)\nFirst words.");
	assert.deepEqual(line.entities.at(-1), {
		type: "expandable_blockquote",
		offset: line.text.indexOf("First words."),
		length: "First words.".length,
	});
});

test("a note of another work item or session is not the closing note", () => {
	const finish: ActivityEntry = {
		at: AT,
		what: "item-finished",
		session: 56,
		item: "AP-7",
		itemTitle: "T",
	};
	const other: ActivityEntry = {
		at: AT,
		what: "note-added",
		session: 56,
		item: "AP-8",
		text: "x",
	};
	const another: ActivityEntry = {
		at: AT,
		what: "note-added",
		session: 57,
		item: "AP-7",
		text: "x",
	};

	assert.equal(lines.write(finish, other).lines.text, "✅ finished AP-7 (T)");
	assert.equal(lines.write(finish, another).lines.text, "✅ finished AP-7 (T)");
});

test("a handoff has the first words of its done in a quote", () => {
	const handoff: ActivityEntry = {
		at: AT,
		what: "session-handed-off",
		session: 56,
		done: "\n- The switch.\n- More.",
	};

	const { lines: line } = lines.write(handoff, undefined);

	assert.equal(line.text, "🏁 handed off\nThe switch.");
	assert.equal(line.entities.at(-1)?.type, "expandable_blockquote");
});

test("a handoff whose done is blank has no quote", () => {
	const handoff: ActivityEntry = {
		at: AT,
		what: "session-handed-off",
		session: 56,
		done: "  \n",
	};

	assert.deepEqual(lines.write(handoff, undefined).lines, {
		text: "🏁 handed off",
		entities: [],
	});
});

test("a closing note of 400 characters is cut to 300 and its quote ends with the text", () => {
	const finish: ActivityEntry = {
		at: AT,
		what: "item-finished",
		session: 56,
		item: "AP-7",
		itemTitle: "T",
	};
	const note: ActivityEntry = {
		at: AT,
		what: "note-added",
		session: 56,
		item: "AP-7",
		text: "n".repeat(400),
	};

	const { lines: line } = lines.write(finish, note);
	const quote = line.entities.at(-1);

	assert.equal((quote?.offset ?? 0) + (quote?.length ?? 0), line.text.length);
	assert.equal(quote?.length, 300);
});

test("who is the session's number and its name when the entry has the name", () => {
	const named = { ...claim("AP-7", "T"), sessionName: "telegram formatting" };

	assert.equal(
		lines.write(named, undefined).who,
		"Session 56 · telegram formatting",
	);
});

test("a line with nobody has no name either", () => {
	const push = {
		at: AT,
		what: "push-recorded",
		count: 1,
		branches: [{ name: "main" }],
		sessionName: "x",
	} as ActivityEntry;

	assert.equal(lines.write(push, undefined).who, "");
});
