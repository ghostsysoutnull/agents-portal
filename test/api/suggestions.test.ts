import assert from "node:assert/strict";
import { test } from "node:test";
import { eventKinds, type Portal, portalWithTwoSessions } from "./portal.ts";

// The rules are in docs/design/retrospective.md, "Suggestions, their states
// and their figure (AP-126)".

const SILENCE_LIMIT_MINUTES = 30;
const RETROSPECTIVES = "/projects/AP/retrospectives";
const SUGGESTIONS = `${RETROSPECTIVES}/suggestions`;
const COMMIT = "0123456789abcdef0123456789abcdef01234567";
const TEXT = "The brief says what a missing field gets.";

const NO_FIGURE_YET = {
	before: { workItems: 0, findings: 0 },
	after: { workItems: 0, findings: 0, unsorted: 0 },
};

const MADE = {
	number: 1,
	retrospective: 1,
	kind: 1,
	kindName: "a rule with a gap",
	text: TEXT,
	state: "made",
};

const IN_EFFECT = {
	...MADE,
	state: "in-effect",
	commit: COMMIT,
	figure: NO_FIGURE_YET,
};

// Session 1 holds retrospective 1 of AP, as AP-3, and AP has kind 1, a rule
// with a gap.
async function portalWithKind(): Promise<Portal> {
	const portal = await portalWithTwoSessions();
	await portal.post(RETROSPECTIVES, { session: 1 });
	await portal.post(`${RETROSPECTIVES}/kinds`, {
		session: 1,
		name: "a rule with a gap",
		belongs: "A rule that leaves a case unsaid.",
	});
	return portal;
}

// As portalWithKind, with suggestion 1 made.
async function portalWithSuggestion(): Promise<Portal> {
	const portal = await portalWithKind();
	await suggest(portal);
	return portal;
}

// As portalWithSuggestion, with suggestion 1 in effect.
async function portalWithSuggestionInEffect(): Promise<Portal> {
	const portal = await portalWithSuggestion();
	await setState(portal, { session: 1, state: "in-effect", commit: COMMIT });
	return portal;
}

function suggest(portal: Portal, session = 1) {
	return portal.post(SUGGESTIONS, { session, text: TEXT, kind: 1 });
}

function setState(portal: Portal, body: object, suggestion = "1") {
	return portal.post(`${SUGGESTIONS}/${suggestion}/state`, body);
}

async function countOf(portal: Portal): Promise<number> {
	return (await eventKinds(portal, "AP")).length;
}

async function kindsAfter(portal: Portal, count: number): Promise<string[]> {
	return (await eventKinds(portal, "AP")).slice(count);
}

// Making a suggestion

test("a suggestion is made, and answered as the reading has it with every suggestion of the project", async () => {
	const portal = await portalWithKind();
	const before = await countOf(portal);

	const answer = await suggest(portal);

	assert.equal(answer.status, 200);
	assert.deepEqual(answer.body, { suggestion: MADE, suggestions: [MADE] });
	assert.deepEqual(await kindsAfter(portal, before), [
		"session-seen",
		"suggestion-made",
	]);
});

for (const [what, body] of [
	["without a text", { session: 1, kind: 1 }],
	["with a text that is not text", { session: 1, text: 7, kind: 1 }],
	["with a kind of 0", { session: 1, text: TEXT, kind: 0 }],
	["with a kind that has a fraction", { session: 1, text: TEXT, kind: 1.5 }],
	["with a session of 0", { session: 0, text: TEXT, kind: 1 }],
] as const) {
	test(`a suggestion ${what} is refused with 400, before the sign of life`, async () => {
		const portal = await portalWithKind();
		const before = await countOf(portal);

		const answer = await portal.post(SUGGESTIONS, body);

		assert.equal(answer.status, 400);
		assert.equal(await countOf(portal), before);
	});
}

test("a suggestion whose text does not fit is refused with 400, after the sign of life", async () => {
	const portal = await portalWithKind();
	const before = await countOf(portal);

	const answer = await portal.post(SUGGESTIONS, {
		session: 1,
		text: "",
		kind: 1,
	});

	assert.equal(answer.status, 400);
	assert.equal(
		answer.body.refusal,
		`The suggestion's "text" does not fit: it is empty. Fix it and make the suggestion again.`,
	);
	assert.deepEqual(await kindsAfter(portal, before), ["session-seen"]);
});

test("a suggestion about a kind the project does not have is refused with 404, after the sign of life", async () => {
	const portal = await portalWithKind();
	const before = await countOf(portal);

	const answer = await portal.post(SUGGESTIONS, {
		session: 1,
		text: TEXT,
		kind: 9,
	});

	assert.equal(answer.status, 404);
	assert.equal(
		answer.body.refusal,
		"There is no kind 9 in project AP: make the kind first, or read the retrospective for the kinds.",
	);
	assert.deepEqual(await kindsAfter(portal, before), ["session-seen"]);
});

test("the fourth suggestion of a retrospective is refused with 409", async () => {
	const portal = await portalWithKind();
	for (let count = 0; count < 3; count++) {
		await suggest(portal);
	}
	const before = await countOf(portal);

	const answer = await suggest(portal);

	assert.equal(answer.status, 409);
	assert.equal(
		answer.body.refusal,
		"Retrospective 1 has made 3 suggestions already, the most one retrospective makes.",
	);
	assert.deepEqual(await kindsAfter(portal, before), ["session-seen"]);
});

test("a suggestion with no retrospective under way is refused with 409, after the sign of life", async () => {
	const portal = await portalWithTwoSessions();
	const before = await countOf(portal);

	const answer = await suggest(portal);

	assert.equal(answer.status, 409);
	assert.equal(
		answer.body.refusal,
		"No retrospective is under way in project AP: start one first.",
	);
	assert.deepEqual(await kindsAfter(portal, before), ["session-seen"]);
});

test("a suggestion in a project that does not exist is refused with 404", async () => {
	const portal = await portalWithKind();

	const answer = await portal.post("/projects/QQ/retrospectives/suggestions", {
		session: 1,
		text: TEXT,
		kind: 1,
	});

	assert.equal(answer.status, 404);
});

test("a field beside those of a suggestion is not refused", async () => {
	const portal = await portalWithKind();

	const answer = await portal.post(SUGGESTIONS, {
		session: 1,
		text: TEXT,
		kind: 1,
		state: "helped",
	});

	assert.equal(answer.status, 200);
	assert.equal(answer.body.suggestion.state, "made");
});

test("a dead session that held the retrospective comes back with its suggestion, which is made", async () => {
	const portal = await portalWithKind();
	portal.atMinute(SILENCE_LIMIT_MINUTES);

	const answer = await suggest(portal);

	assert.equal(answer.status, 200);
	assert.equal(answer.body.suggestion.number, 1);
	assert.deepEqual(answer.body.cameBack, { item: "AP-3", regained: true });
});

test("a dead session whose retrospective another session took over since is refused, and told it did not get it back", async () => {
	const portal = await portalWithKind();
	portal.atMinute(SILENCE_LIMIT_MINUTES);
	await portal.post(RETROSPECTIVES, { session: 2 });

	const answer = await suggest(portal);

	assert.equal(answer.status, 409);
	assert.equal(
		answer.body.refusal,
		"Session 1 does not hold retrospective 1, work item AP-3: session 2 holds it, so ask that session to finish or hand off.",
	);
	assert.deepEqual(answer.body.cameBack, { item: "AP-3", regained: false });
});

// Setting a state

test("a state is set, and answered as the reading has it with every suggestion of the project", async () => {
	const portal = await portalWithSuggestion();
	const before = await countOf(portal);

	const answer = await setState(portal, {
		session: 1,
		state: "in-effect",
		commit: COMMIT,
	});

	assert.equal(answer.status, 200);
	assert.deepEqual(answer.body, {
		suggestion: IN_EFFECT,
		suggestions: [IN_EFFECT],
	});
	assert.deepEqual(await kindsAfter(portal, before), [
		"session-seen",
		"suggestion-state-set",
	]);
});

test("a suggestion is judged by a later retrospective, with why", async () => {
	const portal = await portalWithSuggestionInEffect();
	await portal.post("/projects/AP/items/AP-3/finish", { session: 1 });
	await portal.post(RETROSPECTIVES, { session: 1 });

	const answer = await setState(portal, {
		session: 1,
		state: "helped",
		why: "The faults of its kind fell.",
	});

	assert.equal(answer.status, 200);
	assert.deepEqual(answer.body.suggestion, {
		...IN_EFFECT,
		state: "helped",
		why: "The faults of its kind fell.",
		figureJudged: NO_FIGURE_YET,
	});
});

for (const [what, body] of [
	["a state of made", { session: 1, state: "made" }],
	["a state that is not known", { session: 1, state: "kept", why: "No." }],
	["no state", { session: 1, why: "No." }],
	[
		"a commit beside why",
		{ session: 1, state: "in-effect", commit: COMMIT, why: "No." },
	],
	[
		"a commit of 39 characters",
		{ session: 1, state: "in-effect", commit: COMMIT.slice(1) },
	],
	["a why that is not text", { session: 1, state: "withdrawn", why: 3 }],
	["a session of 0", { session: 0, state: "in-effect", commit: COMMIT }],
] as const) {
	test(`a state with ${what} is refused with 400, before the sign of life`, async () => {
		const portal = await portalWithSuggestion();
		const before = await countOf(portal);

		const answer = await setState(portal, body);

		assert.equal(answer.status, 400);
		assert.equal(await countOf(portal), before);
	});
}

test("a commit that is not a commit's id is refused with the problem of the repository's address", async () => {
	const portal = await portalWithSuggestion();

	const answer = await setState(portal, {
		session: 1,
		state: "in-effect",
		commit: COMMIT.toUpperCase(),
	});

	assert.equal(
		answer.body.refusal,
		`The input does not fit at "commit": a commit's id is 40 characters, each a digit or a letter from a to f. Fix it and call again.`,
	);
});

for (const [what, body, field, problem] of [
	[
		"in-effect with no commit",
		{ session: 1, state: "in-effect" },
		"commit",
		"in-effect takes the commit that put it into effect",
	],
	[
		"helped with a commit",
		{ session: 1, state: "helped", commit: COMMIT, why: "It fell." },
		"commit",
		"only in-effect takes a commit",
	],
	[
		"withdrawn with no why",
		{ session: 1, state: "withdrawn" },
		"why",
		"helped and withdrawn take why",
	],
	[
		"in-effect with a why",
		{ session: 1, state: "in-effect", commit: COMMIT, why: "It is done." },
		"why",
		"in-effect takes no why",
	],
	[
		"in-effect with a why and no commit, where the commit is named first",
		{ session: 1, state: "in-effect", why: "It is done." },
		"commit",
		"in-effect takes the commit that put it into effect",
	],
] as const) {
	test(`a state ${what} is refused at "${field}" with the portal's own problem`, async () => {
		const portal = await portalWithSuggestion();
		const before = await countOf(portal);

		const answer = await setState(portal, body);

		assert.equal(answer.status, 400);
		assert.equal(
			answer.body.refusal,
			`The input does not fit at "${field}": ${problem}. Fix it and call again.`,
		);
		assert.equal(await countOf(portal), before);
	});
}

test("a why that does not fit is refused with 400, after the sign of life", async () => {
	const portal = await portalWithSuggestion();
	const before = await countOf(portal);

	const answer = await setState(portal, {
		session: 1,
		state: "withdrawn",
		why: "",
	});

	assert.equal(answer.status, 400);
	assert.equal(
		answer.body.refusal,
		`The suggestion's "why" does not fit: it is empty. Fix it and set the state again.`,
	);
	assert.deepEqual(await kindsAfter(portal, before), ["session-seen"]);
});

for (const suggestion of ["abc", "0", "007"]) {
	test(`a suggestion ${suggestion} in the address is refused with 404, after the sign of life`, async () => {
		const portal = await portalWithSuggestion();
		const before = await countOf(portal);

		const answer = await setState(
			portal,
			{ session: 1, state: "in-effect", commit: COMMIT },
			suggestion,
		);

		assert.equal(answer.status, 404);
		assert.equal(
			answer.body.refusal,
			`There is no suggestion ${suggestion} in project AP: read the retrospective for the suggestions.`,
		);
		assert.deepEqual(await kindsAfter(portal, before), ["session-seen"]);
	});
}

test("a suggestion in the address that is not a number is refused also while the retrospective is not held", async () => {
	const portal = await portalWithSuggestion();

	const answer = await setState(
		portal,
		{ session: 2, state: "in-effect", commit: COMMIT },
		"abc",
	);

	assert.equal(answer.status, 404);
	assert.equal(
		answer.body.refusal,
		"There is no suggestion abc in project AP: read the retrospective for the suggestions.",
	);
});

test("a suggestion the project does not have is refused with 404", async () => {
	const portal = await portalWithSuggestion();

	const answer = await setState(
		portal,
		{ session: 1, state: "in-effect", commit: COMMIT },
		"9",
	);

	assert.equal(answer.status, 404);
	assert.equal(
		answer.body.refusal,
		"There is no suggestion 9 in project AP: read the retrospective for the suggestions.",
	);
});

test("a move that is not allowed is refused with 409", async () => {
	const portal = await portalWithSuggestion();

	const answer = await setState(portal, {
		session: 1,
		state: "helped",
		why: "It fell.",
	});

	assert.equal(answer.status, 409);
	assert.equal(
		answer.body.refusal,
		"Suggestion 1 cannot go from made to helped: made goes to in-effect or withdrawn, in-effect to helped or withdrawn, helped to withdrawn, and withdrawn is the end.",
	);
});

test("a judgement by the retrospective that put it into effect is refused with 409", async () => {
	const portal = await portalWithSuggestionInEffect();

	const answer = await setState(portal, {
		session: 1,
		state: "withdrawn",
		why: "It did not help.",
	});

	assert.equal(answer.status, 409);
	assert.equal(
		answer.body.refusal,
		"Suggestion 1 was put into effect by retrospective 1, which is under way: a later retrospective judges it.",
	);
});

test("a state by a session that does not hold the retrospective is refused with 409", async () => {
	const portal = await portalWithSuggestion();

	const answer = await setState(portal, {
		session: 2,
		state: "in-effect",
		commit: COMMIT,
	});

	assert.equal(answer.status, 409);
});

test("a field beside those of a state is not refused", async () => {
	const portal = await portalWithSuggestion();

	const answer = await setState(portal, {
		session: 1,
		state: "in-effect",
		commit: COMMIT,
		text: "Another text.",
	});

	assert.equal(answer.status, 200);
	assert.equal(answer.body.suggestion.text, TEXT);
});

test("a dead session that held the retrospective comes back with a state, which is set", async () => {
	const portal = await portalWithSuggestion();
	portal.atMinute(SILENCE_LIMIT_MINUTES);

	const answer = await setState(portal, {
		session: 1,
		state: "in-effect",
		commit: COMMIT,
	});

	assert.equal(answer.status, 200);
	assert.deepEqual(answer.body.cameBack, { item: "AP-3", regained: true });
});

// The reading and the briefing

test("the reading and the answer of a start have the suggestions", async () => {
	const portal = await portalWithSuggestionInEffect();

	const reading = await portal.get(RETROSPECTIVES);
	const start = await portal.post(RETROSPECTIVES, { session: 1 });

	assert.deepEqual(reading.body.suggestions, [IN_EFFECT]);
	assert.deepEqual(start.body.suggestions, [IN_EFFECT]);
});

// docs/design/retrospective.md, "The figure as judged, in the answers and the
// agents' text (AP-248)".

// As portalWithSuggestionInEffect, then session 2 finishes AP-1 with one
// fault, and retrospective 2 starts, as AP-4, held by session 1.
async function portalWithWorkAfter(): Promise<Portal> {
	const portal = await portalWithSuggestionInEffect();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 2 });
	await portal.post("/projects/AP/items/AP-1/finding", {
		foundBy: "reviewer",
		text: "A fault.",
		countsAgainst: "main",
	});
	await portal.post("/projects/AP/items/AP-1/finish", { session: 2 });
	await portal.post("/projects/AP/items/AP-3/finish", { session: 1 });
	await portal.post(RETROSPECTIVES, { session: 1 });
	return portal;
}

const ONE_UNSORTED_AFTER = {
	before: { workItems: 0, findings: 0 },
	after: { workItems: 1, findings: 0, unsorted: 1 },
};

test("the answer of state has the figure as judged, in the suggestion and in the suggestions", async () => {
	const portal = await portalWithWorkAfter();

	const answer = await setState(portal, {
		session: 1,
		state: "withdrawn",
		why: "It did not help.",
	});

	const withdrawn = {
		...MADE,
		state: "withdrawn",
		commit: COMMIT,
		why: "It did not help.",
		figureJudged: ONE_UNSORTED_AFTER,
	};
	assert.deepEqual(answer.body, {
		suggestion: withdrawn,
		suggestions: [withdrawn],
	});
});

// As portalWithWorkAfter, with suggestion 1 withdrawn by retrospective 2.
async function portalWithWithdrawn(): Promise<Portal> {
	const portal = await portalWithWorkAfter();
	await setState(portal, {
		session: 1,
		state: "withdrawn",
		why: "It did not help.",
	});
	return portal;
}

test("the answer of suggest has the figure as judged of a withdrawn suggestion, and no figure now", async () => {
	const portal = await portalWithWithdrawn();

	const answer = await suggest(portal);

	const [withdrawn] = answer.body.suggestions;
	assert.equal(answer.status, 200);
	assert.deepEqual(withdrawn.figureJudged, ONE_UNSORTED_AFTER);
	assert.equal("figure" in withdrawn, false);
});

test("the answer of a start has the figure as judged of a withdrawn suggestion, and no figure now", async () => {
	const portal = await portalWithWithdrawn();
	await portal.post("/projects/AP/items/AP-4/finish", { session: 1 });

	const answer = await portal.post(RETROSPECTIVES, { session: 1 });

	const [withdrawn] = answer.body.suggestions;
	assert.equal(answer.status, 200);
	assert.deepEqual(withdrawn.figureJudged, ONE_UNSORTED_AFTER);
	assert.equal("figure" in withdrawn, false);
});

test("the reading and one retrospective keep the figure as judged after the finding is sorted", async () => {
	const portal = await portalWithWorkAfter();
	await setState(portal, { session: 1, state: "helped", why: "It helped." });
	await portal.post(`${RETROSPECTIVES}/sort`, {
		session: 1,
		findings: [{ item: "AP-1", number: 1, kind: 1 }],
	});

	const reading = await portal.get(RETROSPECTIVES);
	const first = await portal.get(`${RETROSPECTIVES}/1`);
	const second = await portal.get(`${RETROSPECTIVES}/2`);

	const sortedAfter = { workItems: 1, findings: 1, unsorted: 0 };
	assert.deepEqual(
		reading.body.suggestions[0].figureJudged,
		ONE_UNSORTED_AFTER,
	);
	assert.deepEqual(reading.body.suggestions[0].figure.after, sortedAfter);
	assert.deepEqual(first.body.suggestions[0].figureJudged, ONE_UNSORTED_AFTER);
	assert.deepEqual(second.body.judged[0].figure, ONE_UNSORTED_AFTER);
});

test("the briefing of lead and of its address has the suggestions still watched", async () => {
	const portal = await portalWithSuggestionInEffect();

	const lead = await portal.post("/projects/AP/lead", { agent: "Claude Code" });
	const briefing = await portal.get("/projects/AP/briefing");

	assert.deepEqual(lead.body.briefing.suggestionsWatched, [IN_EFFECT]);
	assert.deepEqual(briefing.body.briefing.suggestionsWatched, [IN_EFFECT]);
});

test("the briefing has no suggestions still watched when none is in effect", async () => {
	const portal = await portalWithSuggestion();

	const lead = await portal.post("/projects/AP/lead", { agent: "Claude Code" });
	const briefing = await portal.get("/projects/AP/briefing");

	assert.equal("suggestionsWatched" in lead.body.briefing, false);
	assert.equal("suggestionsWatched" in briefing.body.briefing, false);
});
