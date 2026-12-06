import assert from "node:assert/strict";
import { test } from "node:test";
import { eventKinds, type Portal, portalWithTwoSessions } from "./portal.ts";

// The rules are in docs/design/retrospective.md, "Kinds of fault, and findings
// sorted into them (AP-125)".

const SILENCE_LIMIT_MINUTES = 30;
const RETROSPECTIVES = "/projects/AP/retrospectives";
const KINDS = `${RETROSPECTIVES}/kinds`;
const SORT = `${RETROSPECTIVES}/sort`;

const A_RULE_WITH_A_GAP = {
	name: "a rule with a gap",
	belongs: "A rule that leaves a case unsaid.",
};

// Session 1 holds retrospective 1 of AP, as AP-3. AP-1 has a fault and a
// rejected finding, and AP has kind 1, a rule with a gap.
async function portalWithKind(): Promise<Portal> {
	const portal = await portalWithTwoSessions();
	await portal.post(RETROSPECTIVES, { session: 1 });
	await portal.post("/projects/AP/items/AP-1/finding", {
		foundBy: "reviewer",
		text: "The refusal's status is not named.",
		countsAgainst: "main",
	});
	await portal.post("/projects/AP/items/AP-1/finding", {
		foundBy: "tester",
		text: "The page has no title.",
		rejected: true,
	});
	await portal.post(KINDS, { session: 1, ...A_RULE_WITH_A_GAP });
	return portal;
}

async function countOf(portal: Portal): Promise<number> {
	return (await eventKinds(portal, "AP")).length;
}

async function kindsAfter(portal: Portal, count: number): Promise<string[]> {
	return (await eventKinds(portal, "AP")).slice(count);
}

function sortBy(portal: Portal, session: number, findings: object[]) {
	return portal.post(SORT, { session, findings });
}

const FIRST_FAULT_TO_KIND_1 = { item: "AP-1", number: 1, kind: 1 };

const UNSORTED_FAULT = {
	item: "AP-1",
	number: 1,
	at: "2026-12-04T12:00:00Z",
	foundBy: "reviewer",
	text: "The refusal's status is not named.",
	countsAgainst: "main",
};

const UNSORTED_REJECTED = {
	item: "AP-1",
	number: 2,
	at: "2026-12-04T12:00:00Z",
	foundBy: "tester",
	text: "The page has no title.",
	rejected: true,
};

// Making a kind

test("a kind is made, and answered with the kinds of the project", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post(RETROSPECTIVES, { session: 1 });
	const before = await countOf(portal);

	const answer = await portal.post(KINDS, { session: 1, ...A_RULE_WITH_A_GAP });

	assert.equal(answer.status, 200);
	const kind = {
		number: 1,
		...A_RULE_WITH_A_GAP,
		faultsCaught: 0,
		findingsRejected: 0,
	};
	assert.deepEqual(answer.body, { kind, kinds: [kind] });
	assert.deepEqual(await kindsAfter(portal, before), [
		"session-seen",
		"kind-created",
	]);
});

for (const [what, body] of [
	["without a name", { session: 1, belongs: "What belongs here." }],
	[
		"with what belongs under it not text",
		{ session: 1, name: "a", belongs: 3 },
	],
	["with a session of 0", { session: 0, ...A_RULE_WITH_A_GAP }],
] as const) {
	test(`a kind ${what} is refused with 400, before the sign of life`, async () => {
		const portal = await portalWithKind();
		const before = await countOf(portal);

		const answer = await portal.post(KINDS, body);

		assert.equal(answer.status, 400);
		assert.equal(await countOf(portal), before);
	});
}

test("a kind whose name does not fit is refused with 400, after the sign of life", async () => {
	const portal = await portalWithKind();
	const before = await countOf(portal);

	const answer = await portal.post(KINDS, {
		session: 1,
		name: "",
		belongs: "What belongs here.",
	});

	assert.equal(answer.status, 400);
	assert.equal(
		answer.body.refusal,
		`The kind's "name" does not fit: it is empty. Fix it and make the kind again.`,
	);
	assert.deepEqual(await kindsAfter(portal, before), ["session-seen"]);
});

test("a kind whose name the project has already is refused with 409", async () => {
	const portal = await portalWithKind();

	const answer = await portal.post(KINDS, {
		session: 1,
		name: "A rule with a gap",
		belongs: "What belongs here.",
	});

	assert.equal(answer.status, 409);
	assert.equal(
		answer.body.refusal,
		`Kind 1 is named "a rule with a gap" already: sort the findings under it, or choose another name.`,
	);
});

test("a kind with no retrospective under way is refused with 409, after the sign of life", async () => {
	const portal = await portalWithTwoSessions();
	const before = await countOf(portal);

	const answer = await portal.post(KINDS, { session: 1, ...A_RULE_WITH_A_GAP });

	assert.equal(answer.status, 409);
	assert.equal(
		answer.body.refusal,
		"No retrospective is under way in project AP: start one first.",
	);
	assert.deepEqual(await kindsAfter(portal, before), ["session-seen"]);
});

test("a field beside those of a kind is not refused", async () => {
	const portal = await portalWithKind();

	const answer = await portal.post(KINDS, {
		session: 1,
		name: "a test that cannot fail",
		belongs: "What belongs here.",
		kind: 9,
	});

	assert.equal(answer.status, 200);
	assert.equal(answer.body.kind.number, 2);
});

test("a kind in a project that does not exist is refused with 404", async () => {
	const portal = await portalWithKind();

	const answer = await portal.post("/projects/QQ/retrospectives/kinds", {
		session: 1,
		...A_RULE_WITH_A_GAP,
	});

	assert.equal(answer.status, 404);
});

// Sorting

test("a sorting is answered with its counts, the kinds and the findings still under no kind", async () => {
	const portal = await portalWithKind();
	const before = await countOf(portal);

	const answer = await sortBy(portal, 1, [FIRST_FAULT_TO_KIND_1]);

	assert.equal(answer.status, 200);
	assert.deepEqual(answer.body, {
		sorted: 1,
		unchanged: 0,
		kinds: [
			{ number: 1, ...A_RULE_WITH_A_GAP, faultsCaught: 1, findingsRejected: 0 },
		],
		unsorted: { findings: [UNSORTED_REJECTED], rest: 0 },
	});
	assert.deepEqual(await kindsAfter(portal, before), [
		"session-seen",
		"findings-sorted",
	]);
});

test("a sorting whose findings are under their kind already adds only its sign of life", async () => {
	const portal = await portalWithKind();
	await sortBy(portal, 1, [FIRST_FAULT_TO_KIND_1]);
	const before = await countOf(portal);

	const answer = await sortBy(portal, 1, [FIRST_FAULT_TO_KIND_1]);

	assert.equal(answer.status, 200);
	assert.deepEqual([answer.body.sorted, answer.body.unchanged], [0, 1]);
	assert.deepEqual(await kindsAfter(portal, before), ["session-seen"]);
});

function entries(count: number): object[] {
	return Array.from({ length: count }, (_, index) => ({
		item: "AP-1",
		number: index + 1,
		kind: 1,
	}));
}

for (const [what, body] of [
	["without findings", { session: 1 }],
	["with an empty list", { session: 1, findings: [] }],
	["with 201 entries", { session: 1, findings: entries(201) }],
	[
		"with an entry whose number is 0",
		{ session: 1, findings: [{ item: "AP-1", number: 0, kind: 1 }] },
	],
	[
		"with an entry whose kind has a fraction",
		{ session: 1, findings: [{ item: "AP-1", number: 1, kind: 1.5 }] },
	],
	[
		"with an entry that has no work item",
		{ session: 1, findings: [{ number: 1, kind: 1 }] },
	],
	[
		"with a session that is not a whole number from 1",
		{ session: -1, findings: [FIRST_FAULT_TO_KIND_1] },
	],
] as const) {
	test(`a sorting ${what} is refused with 400, before the sign of life`, async () => {
		const portal = await portalWithKind();
		const before = await countOf(portal);

		const answer = await portal.post(SORT, body);

		assert.equal(answer.status, 400);
		assert.equal(await countOf(portal), before);
	});
}

test("a sorting that lists a finding twice is refused with 400, after the sign of life", async () => {
	const portal = await portalWithKind();
	const before = await countOf(portal);

	const answer = await sortBy(portal, 1, [
		FIRST_FAULT_TO_KIND_1,
		FIRST_FAULT_TO_KIND_1,
	]);

	assert.equal(answer.status, 400);
	assert.equal(
		answer.body.refusal,
		"Finding 1 of work item AP-1 is in the list twice: list each finding once.",
	);
	assert.deepEqual(await kindsAfter(portal, before), ["session-seen"]);
});

for (const [what, entry, status] of [
	[
		"a work item that does not exist",
		{ item: "AP-9", number: 1, kind: 1 },
		404,
	],
	[
		"a finding the work item does not have",
		{ item: "AP-1", number: 9, kind: 1 },
		404,
	],
	[
		"a kind the project does not have",
		{ item: "AP-1", number: 1, kind: 9 },
		404,
	],
] as const) {
	test(`a sorting with ${what} is refused with ${status}, after the sign of life`, async () => {
		const portal = await portalWithKind();
		const before = await countOf(portal);

		const answer = await sortBy(portal, 1, [entry]);

		assert.equal(answer.status, status);
		assert.deepEqual(await kindsAfter(portal, before), ["session-seen"]);
	});
}

test("a sorting with a withdrawn finding is refused with 409", async () => {
	const portal = await portalWithKind();
	await portal.post("/projects/AP/items/AP-1/findings/1/withdraw", {});

	const answer = await sortBy(portal, 1, [FIRST_FAULT_TO_KIND_1]);

	assert.equal(answer.status, 409);
});

test("a sorting with a finding for later is refused with 409", async () => {
	const portal = await portalWithKind();
	await portal.post("/projects/AP/items/AP-1/finding", {
		foundBy: "reviewer",
		text: "Later.",
		forLater: "AP-2",
	});

	const answer = await sortBy(portal, 1, [
		{ item: "AP-1", number: 3, kind: 1 },
	]);

	assert.equal(answer.status, 409);
	assert.equal(
		answer.body.refusal,
		"Finding 3 of work item AP-1 is for later: only a fault or a rejected finding is sorted.",
	);
});

test("a field beside the others, in the body or in an entry, is not refused and not recorded", async () => {
	const portal = await portalWithKind();

	const answer = await portal.post(SORT, {
		session: 1,
		findings: [{ ...FIRST_FAULT_TO_KIND_1, why: "It is a gap." }],
		retrospective: 1,
	});

	assert.equal(answer.status, 200);
	const sorted = await portal.get("/projects/AP/events");
	assert.deepEqual(sorted.body.events.at(-1).details, {
		findings: [FIRST_FAULT_TO_KIND_1],
	});
});

test("a dead session that held the retrospective comes back with its sorting, which goes through", async () => {
	const portal = await portalWithKind();
	portal.atMinute(SILENCE_LIMIT_MINUTES);

	const answer = await sortBy(portal, 1, [FIRST_FAULT_TO_KIND_1]);

	assert.equal(answer.status, 200);
	assert.equal(answer.body.sorted, 1);
	assert.deepEqual(answer.body.cameBack, { item: "AP-3", regained: true });
});

test("a dead session whose retrospective another session took over since is refused, and told it did not get it back", async () => {
	const portal = await portalWithKind();
	portal.atMinute(SILENCE_LIMIT_MINUTES);
	await portal.post(RETROSPECTIVES, { session: 2 });

	const answer = await sortBy(portal, 1, [FIRST_FAULT_TO_KIND_1]);

	assert.equal(answer.status, 409);
	assert.equal(
		answer.body.refusal,
		"Session 1 does not hold retrospective 1, work item AP-3: session 2 holds it, so ask that session to finish or hand off.",
	);
	assert.deepEqual(answer.body.cameBack, { item: "AP-3", regained: false });
});

// The reading

test("the reading and the answer of a start have the kinds and the findings under no kind", async () => {
	const portal = await portalWithKind();
	const kinds = [
		{ number: 1, ...A_RULE_WITH_A_GAP, faultsCaught: 0, findingsRejected: 0 },
	];
	const unsorted = { findings: [UNSORTED_FAULT, UNSORTED_REJECTED], rest: 0 };

	const reading = await portal.get(RETROSPECTIVES);
	const start = await portal.post(RETROSPECTIVES, { session: 1 });

	assert.deepEqual(reading.body.kinds, kinds);
	assert.deepEqual(reading.body.unsorted, unsorted);
	assert.deepEqual(start.body.kinds, kinds);
	assert.deepEqual(start.body.unsorted, unsorted);
});
