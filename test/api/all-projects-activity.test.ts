import assert from "node:assert/strict";
import { test } from "node:test";
import {
	handOffSessionOfAP,
	portalWithTwoProjects,
	requestOfAP,
	requestOfXY,
} from "./all-projects-portal.ts";
import { eventKinds, Portal } from "./portal.ts";

const ACTIVITY = "/activity";

async function createProjects(portal: Portal, count: number): Promise<void> {
	for (let made = 1; made <= count; made++) {
		await portal.post("/projects", {
			key: `P${made}`,
			name: `Project ${made}`,
		});
	}
}

test("the answer has the window, the spending, the projects, the questions, the work and the feed", async () => {
	const portal = await portalWithTwoProjects();

	const { status, body } = await portal.get(ACTIVITY);

	assert.equal(status, 200);
	assert.deepEqual(Object.keys(body), [
		"asOf",
		"minutes",
		"from",
		"stepSeconds",
		"spending",
		"projects",
		"questions",
		"work",
		"feed",
	]);
});

test("the window is that of the timeline, as of the clock's time", async () => {
	const portal = await portalWithTwoProjects();

	const { body } = await portal.get(`${ACTIVITY}?minutes=10`);

	assert.deepEqual(
		[body.asOf, body.minutes, body.from, body.stepSeconds],
		["2026-12-05T16:12:00Z", 10, "2026-12-05T16:02:00Z", 5],
	);
});

test("with no minutes the window is the last 2", async () => {
	const portal = await portalWithTwoProjects();

	const { body } = await portal.get(ACTIVITY);

	assert.equal(body.minutes, 2);
});

for (const minutes of ["7", "", "abc", "05"]) {
	test(`a minutes of "${minutes}" is refused with 400`, async () => {
		const portal = await portalWithTwoProjects();

		const { status, body } = await portal.get(`${ACTIVITY}?minutes=${minutes}`);

		assert.equal(status, 400);
		assert.match(body.refusal, /minutes/);
	});
}

test("with no project the lists are empty and the spending is of nothing", async () => {
	const portal = new Portal();

	const { body } = await portal.get(ACTIVITY);

	assert.deepEqual(
		[body.projects, body.spending],
		[
			[],
			{
				seconds: 60,
				now: { costUsd: 0, outputTokens: 0, requests: 0 },
				trace: [],
			},
		],
	);
});

test("each project has its key, its name, its colour and its sessions, in the order they were created", async () => {
	const portal = await portalWithTwoProjects();

	const { body } = await portal.get(ACTIVITY);

	assert.deepEqual(
		body.projects.map(({ key, name, colour }: Record<string, unknown>) => ({
			key,
			name,
			colour,
		})),
		[
			{ key: "AP", name: "Agents Portal", colour: 1 },
			{ key: "XY", name: "Another project", colour: 2 },
		],
	);
});

test("the sixth project has the sixth colour and the seventh the first again", async () => {
	const portal = new Portal();
	await createProjects(portal, 7);

	const { body } = await portal.get(ACTIVITY);

	assert.deepEqual(
		body.projects.map(({ colour }: { colour: number }) => colour),
		[1, 2, 3, 4, 5, 6, 1],
	);
});

test("a project's sessions are what its timeline answers at the same time, key for key", async () => {
	const portal = await portalWithTwoProjects();
	await requestOfAP(portal, "2026-12-05T16:11:50Z");

	const { body } = await portal.get(ACTIVITY);

	const ofAP = await portal.get("/projects/AP/timeline");
	const ofXY = await portal.get("/projects/XY/timeline");
	assert.deepEqual(
		body.projects.map(({ sessions }: { sessions: unknown }) => sessions),
		[ofAP.body.sessions, ofXY.body.sessions],
	);
});

test("two projects that each have a session 1 each have their own lane", async () => {
	const portal = await portalWithTwoProjects();

	const { body } = await portal.get(ACTIVITY);

	assert.deepEqual(
		body.projects.map(({ sessions }: { sessions: Record<string, unknown>[] }) =>
			sessions.map(({ session, item }) => ({
				number: (session as { number: number }).number,
				item,
			})),
		),
		[
			[
				{
					number: 1,
					item: { id: "AP-1", kind: "task", title: "A task of AP" },
				},
			],
			[{ number: 1, item: undefined }],
		],
	);
});

test("a project with no live session has an empty list of sessions", async () => {
	const portal = await portalWithTwoProjects();
	await portal.post("/projects", { key: "QQ", name: "A quiet project" });

	const { body } = await portal.get(ACTIVITY);

	assert.deepEqual(body.projects.at(-1).sessions, []);
});

test("a project's spending is the figure of now of its timeline", async () => {
	const portal = await portalWithTwoProjects();
	await requestOfAP(portal, "2026-12-05T16:11:50Z");

	const { body } = await portal.get(ACTIVITY);

	const ofAP = await portal.get("/projects/AP/timeline");
	assert.deepEqual(body.projects[0].spending, ofAP.body.spending.now);
});

test("a project of whose spending nothing is known has no spending", async () => {
	const portal = await portalWithTwoProjects();
	await requestOfAP(portal, "2026-12-05T16:11:50Z");

	const { body } = await portal.get(ACTIVITY);

	assert.equal("spending" in body.projects[1], false);
});

test("a project whose live session made a request before the window has a spending of 0", async () => {
	const portal = await portalWithTwoProjects();
	await requestOfAP(portal, "2026-12-05T16:10:30Z");
	portal.atTimeAfterNoon({ hours: 28, minutes: 15 });

	const { body } = await portal.get(ACTIVITY);

	assert.deepEqual(body.projects[0].spending, {
		costUsd: 0,
		outputTokens: 0,
		requests: 0,
	});
});

test("a project whose last session handed off after a request in the last 60 seconds still has its spending", async () => {
	const portal = await portalWithTwoProjects();
	await requestOfAP(portal, "2026-12-05T16:11:50Z");
	await handOffSessionOfAP(portal);

	const { body } = await portal.get(ACTIVITY);

	assert.deepEqual(
		[body.projects[0].sessions, body.projects[0].spending],
		[[], { costUsd: 0.25, outputTokens: 20, requests: 1 }],
	);
});

test("a project whose last session handed off after a request only in the window's trace still has its spending", async () => {
	const portal = await portalWithTwoProjects();
	await requestOfAP(portal, "2026-12-05T16:10:30Z");
	await handOffSessionOfAP(portal);

	const { body } = await portal.get(ACTIVITY);

	assert.deepEqual(
		[body.projects[0].sessions, body.projects[0].spending],
		[[], { costUsd: 0, outputTokens: 0, requests: 0 }],
	);
});

test("the spending of now is the sum of the projects' own", async () => {
	const portal = await portalWithTwoProjects();
	await requestOfAP(portal, "2026-12-05T16:11:50Z");
	await requestOfXY(portal, "2026-12-05T16:11:40Z");
	await requestOfXY(portal, "2026-12-05T16:11:45Z");

	const { body } = await portal.get(ACTIVITY);

	assert.deepEqual(body.spending.now, {
		costUsd: 0.75,
		outputTokens: 60,
		requests: 3,
	});
});

test("the trace adds the moments that both projects have and keeps those only one has, oldest first", async () => {
	const portal = await portalWithTwoProjects();
	await requestOfAP(portal, "2026-12-05T16:11:00Z");
	await requestOfAP(portal, "2026-12-05T16:11:30Z");
	await requestOfXY(portal, "2026-12-05T16:11:31Z");

	const { body } = await portal.get(ACTIVITY);

	const ofAP = await portal.get("/projects/AP/timeline");
	const ofXY = await portal.get("/projects/XY/timeline");
	assert.deepEqual(body.spending.trace, summedTrace(ofAP.body, ofXY.body));
	assert.ok(ofAP.body.spending.trace.length > ofXY.body.spending.trace.length);
});

type Moment = {
	readonly at: string;
	readonly costUsd: number;
	readonly outputTokens: number;
	readonly requests: number;
};

// The two traces added moment by moment, as the test works it out.
function summedTrace(
	...timelines: { spending: { trace: Moment[] } }[]
): Moment[] {
	const byMoment = new Map<string, Moment>();
	for (const moment of timelines.flatMap(({ spending }) => spending.trace)) {
		const before = byMoment.get(moment.at);
		byMoment.set(
			moment.at,
			before === undefined
				? moment
				: {
						at: moment.at,
						costUsd: before.costUsd + moment.costUsd,
						outputTokens: before.outputTokens + moment.outputTokens,
						requests: before.requests + moment.requests,
					},
		);
	}
	return [...byMoment.values()].sort((one, other) =>
		Temporal.Instant.compare(one.at, other.at),
	);
}

test("reading it adds no event, also when it names a session", async () => {
	const portal = await portalWithTwoProjects();
	const before = await eventKinds(portal, "AP");

	await portal.get(`${ACTIVITY}?session=1`);

	assert.deepEqual(await eventKinds(portal, "AP"), before);
});
