import assert from "node:assert/strict";
import { test } from "node:test";
import { eventKinds, type Portal, portalWithTwoSessions } from "./portal.ts";

const FINDING = "/projects/AP/items/AP-1/finding";

// A fault on AP-1 that a reviewer found in a developer's work.
function fault(more: object = {}) {
	return {
		foundBy: "reviewer",
		countsAgainst: "developer",
		text: "A held claim is not refused.",
		...more,
	};
}

function rejectedFinding() {
	return { foundBy: "tester", rejected: true, text: "Not real." };
}

// AP-1 with one fault on it, recorded at noon by an API caller.
async function portalWithFault(): Promise<Portal> {
	const portal = await portalWithTwoSessions();
	await portal.post(FINDING, fault());
	return portal;
}

async function lastEventKinds(
	portal: Portal,
	count: number,
): Promise<string[]> {
	return (await eventKinds(portal, "AP")).slice(-count);
}

// Recording

test("a finding is answered with its work item, the notes and the findings", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/note", { text: "A remark." });
	portal.atMinute(3);

	const answer = await portal.post(FINDING, fault({ foundByRun: "a1b2c3" }));

	assert.equal(answer.status, 200);
	assert.deepEqual(
		[answer.body.item.id, answer.body.notes.length],
		["AP-1", 1],
	);
	assert.deepEqual(answer.body.findings, [
		{
			number: 1,
			at: "2026-12-04T12:03:00Z",
			actor: { kind: "api" },
			foundBy: "reviewer",
			countsAgainst: "developer",
			foundByRun: "a1b2c3",
			text: "A held claim is not refused.",
		},
	]);
});

test("recording a finding also answers the finding it recorded", async () => {
	const portal = await portalWithFault();

	const answer = await portal.post(FINDING, rejectedFinding());

	assert.deepEqual(answer.body.finding, answer.body.findings[1]);
	assert.equal(answer.body.finding.number, 2);
});

test("a finding recorded with a session is recorded as that session, after its sign of life", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.post(FINDING, fault({ session: 2 }));

	assert.deepEqual(answer.body.findings[0].actor, {
		kind: "session",
		session: 2,
	});
	assert.deepEqual(await lastEventKinds(portal, 2), [
		"session-seen",
		"finding-recorded",
	]);
});

test("a finding recorded as rejected is answered as rejected, and adds both events", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.post(FINDING, rejectedFinding());

	assert.equal(answer.body.findings[0].rejected, true);
	assert.equal("countsAgainst" in answer.body.findings[0], false);
	assert.deepEqual(await lastEventKinds(portal, 2), [
		"finding-recorded",
		"finding-rejected",
	]);
});

test("a work item is read with its findings, and their events are in its history", async () => {
	const portal = await portalWithFault();
	await portal.post(FINDING, rejectedFinding());

	const { body } = await portal.get("/projects/AP/items/AP-1");

	assert.deepEqual(
		body.findings.map((finding: { number: number }) => finding.number),
		[1, 2],
	);
	assert.deepEqual(
		body.history.map((event: { kind: string }) => event.kind),
		[
			"item-created",
			"finding-recorded",
			"finding-recorded",
			"finding-rejected",
		],
	);
});

test("a session need not hold the work item to record a finding on it", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });

	const answer = await portal.post(FINDING, fault({ session: 2 }));

	assert.equal(answer.status, 200);
});

// What is refused

const MALFORMED: ReadonlyArray<readonly [string, object]> = [
	["a missing found by", { countsAgainst: "main", text: "A fault." }],
	["a missing text", { foundBy: "human", countsAgainst: "main" }],
	["a text that is not text", fault({ text: 7 })],
	["a rejected that is not true or false", fault({ rejected: "yes" })],
	["a run that is not text", fault({ foundByRun: 12 })],
];

for (const [what, body] of MALFORMED) {
	test(`a finding with ${what} is refused before the sign of life`, async () => {
		const portal = await portalWithTwoSessions();
		const before = await eventKinds(portal, "AP");

		const answer = await portal.post(FINDING, { ...body, session: 1 });

		assert.equal(answer.status, 400);
		assert.deepEqual(await eventKinds(portal, "AP"), before);
	});
}

test("a finding that does not fit the record's rules is refused after the sign of life", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.post(
		FINDING,
		fault({ text: "t".repeat(501), session: 1 }),
	);

	assert.equal(answer.status, 400);
	assert.match(answer.body.refusal, /"text".*501.*500/);
	assert.deepEqual(await lastEventKinds(portal, 1), ["session-seen"]);
});

test("a finding with both counts against and rejected is refused with 400", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.post(FINDING, fault({ rejected: true }));

	assert.equal(answer.status, 400);
	assert.match(answer.body.refusal, /countsAgainst/);
});

test("a finding on a work item of another project is answered as one that does not exist", async () => {
	const portal = await portalWithTwoSessions();

	const answer = await portal.post("/projects/AP/items/XY-1/finding", fault());

	assert.equal(answer.status, 404);
	assert.deepEqual(await eventKinds(portal, "XY"), [
		"project-created",
		"item-created",
	]);
});

test("a finding on a done work item is refused with 409 and told to file a defect", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	await portal.post("/projects/AP/items/AP-1/finish", { session: 1 });

	const answer = await portal.post(FINDING, fault({ session: 1 }));

	assert.equal(answer.status, 409);
	assert.match(answer.body.refusal, /file a defect/);
});

test("a done work item is refused before the finding's fields are judged", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	await portal.post("/projects/AP/items/AP-1/finish", { session: 1 });

	const answer = await portal.post(FINDING, fault({ text: "" }));

	assert.equal(answer.status, 409);
});

// Rejecting and withdrawing

test("a fault that is rejected is answered as rejected, counting against nobody", async () => {
	const portal = await portalWithFault();

	const answer = await portal.post(
		"/projects/AP/items/AP-1/findings/1/reject",
		{},
	);

	assert.equal(answer.status, 200);
	const [finding] = answer.body.findings;
	assert.deepEqual(
		[finding.rejected, "countsAgainst" in finding],
		[true, false],
	);
	assert.equal(answer.body.item.id, "AP-1");
});

for (const [change, kind] of [
	["reject", "finding-rejected"],
	["withdraw", "finding-withdrawn"],
]) {
	test(`a ${change} with a session is a sign of life, and recorded as that session`, async () => {
		const portal = await portalWithFault();

		await portal.post(`/projects/AP/items/AP-1/findings/1/${change}`, {
			session: 1,
		});

		const { body } = await portal.get("/projects/AP/items/AP-1");
		assert.deepEqual(body.history.at(-1).actor, {
			kind: "session",
			session: 1,
		});
		assert.deepEqual(await lastEventKinds(portal, 2), ["session-seen", kind]);
	});
}

test("a finding that is withdrawn is left out of the answer", async () => {
	const portal = await portalWithFault();

	const answer = await portal.post(
		"/projects/AP/items/AP-1/findings/1/withdraw",
		{},
	);

	assert.equal(answer.status, 200);
	assert.deepEqual(answer.body.findings, []);
	assert.deepEqual(await lastEventKinds(portal, 1), ["finding-withdrawn"]);
});

test("a fault of a done work item can be rejected", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	await portal.post(FINDING, fault({ session: 1 }));
	await portal.post("/projects/AP/items/AP-1/finish", { session: 1 });

	const answer = await portal.post(
		"/projects/AP/items/AP-1/findings/1/reject",
		{ session: 1 },
	);

	assert.equal(answer.status, 200);
});

for (const number of ["0", "2", "-1", "1.5", "01", "one"]) {
	test(`the finding ${number} of a work item with one finding is not found`, async () => {
		const portal = await portalWithFault();

		const answers = await Promise.all(
			["reject", "withdraw"].map((change) =>
				portal.post(`/projects/AP/items/AP-1/findings/${number}/${change}`, {}),
			),
		);

		assert.deepEqual(
			answers.map((answer) => answer.status),
			[404, 404],
		);
	});
}

test("a finding of a work item that does not exist is not found", async () => {
	const portal = await portalWithFault();

	const answer = await portal.post(
		"/projects/AP/items/AP-9/findings/1/withdraw",
		{},
	);

	assert.equal(answer.status, 404);
});

test("a malformed body is refused before the sign of life of a rejection", async () => {
	const portal = await portalWithFault();
	const before = await eventKinds(portal, "AP");

	const answer = await portal.post(
		"/projects/AP/items/AP-1/findings/1/reject",
		{ session: "one" },
	);

	assert.equal(answer.status, 400);
	assert.deepEqual(await eventKinds(portal, "AP"), before);
});

test("a finding that is rejected already is not rejected again", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post(FINDING, rejectedFinding());

	const answer = await portal.post(
		"/projects/AP/items/AP-1/findings/1/reject",
		{},
	);

	assert.equal(answer.status, 409);
});

test("a withdrawn finding is neither rejected nor withdrawn again", async () => {
	const portal = await portalWithFault();
	await portal.post("/projects/AP/items/AP-1/findings/1/withdraw", {});

	const answers = await Promise.all(
		["reject", "withdraw"].map((change) =>
			portal.post(`/projects/AP/items/AP-1/findings/1/${change}`, {}),
		),
	);

	assert.deepEqual(
		answers.map((answer) => answer.status),
		[409, 409],
	);
});

test("the activity feed lists a fault with its work item, its session, its text, who found it and whose work it was in", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post(FINDING, fault({ session: 1 }));

	const { body } = await portal.get("/projects/AP/activity");

	assert.deepEqual(body.feed[0], {
		at: "2026-12-04T12:00:00Z",
		what: "finding-recorded",
		session: 1,
		item: "AP-1",
		itemTitle: "The first task",
		text: "A held claim is not refused.",
		foundBy: "reviewer",
		countsAgainst: "developer",
	});
});

test("the activity feed lists a finding recorded as rejected with its text and who found it, and no one it counts against", async () => {
	const portal = await portalWithTwoSessions();
	await portal.post(FINDING, rejectedFinding());

	const { body } = await portal.get("/projects/AP/activity");

	assert.deepEqual(body.feed[0], {
		at: "2026-12-04T12:00:00Z",
		what: "finding-rejected",
		item: "AP-1",
		itemTitle: "The first task",
		text: "Not real.",
		foundBy: "tester",
	});
});

test("the activity feed lists a withdrawn finding with its text and who found it", async () => {
	const portal = await portalWithFault();
	portal.atMinute(2);
	await portal.post("/projects/AP/items/AP-1/findings/1/withdraw", {});

	const { body } = await portal.get("/projects/AP/activity");

	assert.deepEqual(body.feed[0], {
		at: "2026-12-04T12:02:00Z",
		what: "finding-withdrawn",
		item: "AP-1",
		itemTitle: "The first task",
		text: "A held claim is not refused.",
		foundBy: "reviewer",
	});
});
