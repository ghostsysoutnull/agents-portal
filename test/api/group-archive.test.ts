import assert from "node:assert/strict";
import { test } from "node:test";
import {
	handoffSections,
	type Portal,
	portalWithTwoSessions,
} from "./portal.ts";

// The two kinds of group, as their addresses and their answers name them.
const KINDS = [
	{ key: "slice", plural: "slices", heading: "Slice" },
	{ key: "epic", plural: "epics", heading: "Epic" },
] as const;

type Kind = (typeof KINDS)[number];

const ACTIONS = ["archive", "restore"] as const;

const bySessionOne = { kind: "session", session: 1 };
const byApiCaller = { kind: "api" };

function groupPath(
	{ plural }: Kind,
	{ number, action = "", project = "AP" }: GroupAt,
): string {
	const end = action === "" ? "" : `/${action}`;
	return `/projects/${project}/${plural}/${number}${end}`;
}

type GroupAt = {
	readonly number: number | string;
	readonly action?: string;
	readonly project?: string;
};

// The portal of portalWithTwoSessions, with the slices 1 and 2 and the epics
// 1 and 2 of AP, and the slice 1 and the epic 1 of XY, each titled by its
// number.
async function portalWithGroups(): Promise<Portal> {
	const portal = await portalWithTwoSessions();
	for (const project of ["AP", "AP", "XY"]) {
		for (const { plural, heading } of KINDS) {
			const { body } = await portal.get(`/projects/${project}/${plural}`);
			const title = `${heading} ${body[plural].length + 1}`;
			await portal.post(`/projects/${project}/${plural}`, {
				title,
				description: "",
			});
		}
	}
	return portal;
}

// The events of AP, as kind and actor.
async function eventsOf(portal: Portal): Promise<object[]> {
	const { body } = await portal.get("/projects/AP/events");
	return body.events.map(
		({ kind, actor }: { kind: string; actor: object }) => ({ kind, actor }),
	);
}

async function eventsAfter(
	portal: Portal,
	before: readonly object[],
): Promise<object[]> {
	return (await eventsOf(portal)).slice(before.length);
}

// Places the work item in the slice and the epic 1 of AP, and has session 1
// claim it and finish it.
async function finishInGroupsOne(portal: Portal, item: string): Promise<void> {
	await portal.post(`/projects/AP/items/${item}/place`, { slice: 1 });
	await portal.post(`/projects/AP/items/${item}/place`, { epic: 1 });
	await portal.post(`/projects/AP/items/${item}/claim`, { session: 1 });
	await portal.post(`/projects/AP/items/${item}/finish`, { session: 1 });
}

// Archives the slice 1 and the epic 1 of AP, which hold AP-1, done, and AP-2,
// archived.
async function archiveGroupsOne(portal: Portal): Promise<void> {
	await finishInGroupsOne(portal, "AP-1");
	await portal.post("/projects/AP/items/AP-2/place", { slice: 1 });
	await portal.post("/projects/AP/items/AP-2/place", { epic: 1 });
	await portal.post("/projects/AP/items/AP-2/archive", {});
	for (const kind of KINDS) {
		await portal.post(groupPath(kind, { number: 1, action: "archive" }), {});
	}
}

function numbersOf(groups: readonly { number: number }[]): number[] {
	return groups.map(({ number }) => number);
}

for (const kind of KINDS) {
	const { key, plural, heading } = kind;
	const archiveOne = groupPath(kind, { number: 1, action: "archive" });
	const restoreOne = groupPath(kind, { number: 1, action: "restore" });

	// What the two addresses take and do

	test(`archiving ${key} 1 answers with it alone, archived, with its counts`, async () => {
		const portal = await portalWithGroups();

		const answer = await portal.post(archiveOne, {});

		assert.deepEqual(answer, {
			status: 200,
			body: {
				[key]: {
					number: 1,
					title: `${heading} 1`,
					description: "",
					state: "archived",
					counts: { open: 0, started: 0, done: 0 },
				},
			},
		});
	});

	test(`bringing ${key} 1 back answers with it alone, with the state its work items give`, async () => {
		const portal = await portalWithGroups();
		await finishInGroupsOne(portal, "AP-1");
		await portal.post(archiveOne, {});

		const answer = await portal.post(restoreOne, {});

		assert.equal(answer.status, 200);
		assert.deepEqual(Object.keys(answer.body), [key]);
		assert.equal(
			answer.body[key].state,
			key === "slice" ? "to-be-checked" : "all-done",
		);
	});

	test(`archiving and bringing back ${key} 1 with a session are done by it, after its sign of life`, async () => {
		const portal = await portalWithGroups();
		const before = await eventsOf(portal);

		await portal.post(archiveOne, { session: 1 });
		await portal.post(restoreOne, { session: 1 });

		assert.deepEqual(await eventsAfter(portal, before), [
			{ kind: "session-seen", actor: bySessionOne },
			{ kind: `${key}-archived`, actor: bySessionOne },
			{ kind: "session-seen", actor: bySessionOne },
			{ kind: `${key}-restored`, actor: bySessionOne },
		]);
	});

	test(`archiving ${key} 1 without a session is done by an API caller`, async () => {
		const portal = await portalWithGroups();
		const before = await eventsOf(portal);

		await portal.post(archiveOne, {});

		assert.deepEqual(await eventsAfter(portal, before), [
			{ kind: `${key}-archived`, actor: byApiCaller },
		]);
	});

	test(`archiving ${key} 1 when it is archived already adds no event, is answered as any other, and is still the session's sign of life`, async () => {
		const portal = await portalWithGroups();
		await portal.post(archiveOne, {});
		const before = await eventsOf(portal);

		const answer = await portal.post(archiveOne, { session: 1 });

		assert.equal(answer.body[key].state, "archived");
		assert.deepEqual(await eventsAfter(portal, before), [
			{ kind: "session-seen", actor: bySessionOne },
		]);
	});

	test(`bringing back ${key} 1 when it is not archived adds no event, and is answered as any other`, async () => {
		const portal = await portalWithGroups();
		const before = await eventsOf(portal);

		const answer = await portal.post(restoreOne, {});

		assert.equal(answer.body[key].state, "open");
		assert.deepEqual(await eventsAfter(portal, before), []);
	});

	test(`${key} 1 holding a work item not done is refused with 409 and its line, after the sign of life`, async () => {
		const portal = await portalWithGroups();
		await portal.post("/projects/AP/items/AP-2/place", { [key]: 1 });
		const before = await eventsOf(portal);

		const answer = await portal.post(archiveOne, { session: 1 });

		assert.deepEqual(answer, {
			status: 409,
			body: {
				refusal: `${heading} 1 holds AP-2, which is not done: take it out or archive it first.`,
			},
		});
		assert.deepEqual(await eventsAfter(portal, before), [
			{ kind: "session-seen", actor: bySessionOne },
		]);
	});

	// Which refusal comes first

	for (const action of ACTIONS) {
		const name = `${action} of ${key}`;

		test(`${name}: a body that does not fit is refused with 400 before a project that does not exist, and records nothing`, async () => {
			const portal = await portalWithGroups();
			const before = await eventsOf(portal);

			const answer = await portal.post(
				groupPath(kind, { number: 1, action, project: "NO" }),
				{ session: 0 },
			);

			assert.equal(answer.status, 400);
			assert.deepEqual(await eventsOf(portal), before);
		});

		test(`${name}: a project that does not exist is refused with 404, before a session it does not have`, async () => {
			const portal = await portalWithGroups();

			const answer = await portal.post(
				groupPath(kind, { number: 1, action, project: "NO" }),
				{ session: 9 },
			);

			assert.equal(answer.status, 404);
			assert.match(answer.body.refusal, /no project with the key NO/);
		});

		test(`${name}: a session that is not one of the project is refused with 404, before a ${key} that does not exist`, async () => {
			const portal = await portalWithGroups();

			const answer = await portal.post(groupPath(kind, { number: 9, action }), {
				session: 9,
			});

			assert.equal(answer.status, 404);
			assert.match(answer.body.refusal, /no session 9/);
		});

		test(`${name}: a session that has ended is refused with 409, before a ${key} that does not exist, and records nothing`, async () => {
			const portal = await portalWithGroups();
			await portal.post("/projects/AP/sessions/1/handoff", handoffSections());
			const before = await eventsOf(portal);

			const answer = await portal.post(groupPath(kind, { number: 9, action }), {
				session: 1,
			});

			assert.equal(answer.status, 409);
			assert.deepEqual(await eventsOf(portal), before);
		});

		test(`${name}: a ${key} that does not exist is refused with 404 and its line, after the sign of life`, async () => {
			const portal = await portalWithGroups();
			const before = await eventsOf(portal);

			const answer = await portal.post(groupPath(kind, { number: 9, action }), {
				session: 1,
			});

			assert.deepEqual(answer, {
				status: 404,
				body: {
					refusal: `Project AP has no ${key} 9: list the project's ${plural} for their numbers.`,
				},
			});
			assert.deepEqual(await eventsAfter(portal, before), [
				{ kind: "session-seen", actor: bySessionOne },
			]);
		});

		test(`${name}: a number that is not a whole number is answered as a ${key} that does not exist`, async () => {
			const portal = await portalWithGroups();

			const answer = await portal.post(
				groupPath(kind, { number: "x", action }),
				{},
			);

			assert.equal(answer.status, 404);
		});
	}

	// What an archived one is in the answers

	test(`an archived ${key} is left out of the list of the project's ${plural}`, async () => {
		const portal = await portalWithGroups();
		await portal.post(archiveOne, {});

		const { body } = await portal.get(`/projects/AP/${plural}`);

		assert.deepEqual(numbersOf(body[plural]), [2]);
	});

	test(`an archived ${key} is still read by its number, archived, with its work items and its history`, async () => {
		const portal = await portalWithGroups();
		await archiveGroupsOne(portal);

		const { body } = await portal.get(groupPath(kind, { number: 1 }));

		assert.equal(body[key].state, "archived");
		assert.deepEqual(body[key].counts, { open: 0, started: 0, done: 1 });
		assert.deepEqual(
			body.items.map(({ id }: { id: string }) => id),
			["AP-1"],
		);
		assert.equal(body[key].history.at(-1).kind, `${key}-archived`);
	});

	test(`an edit of an archived ${key} is taken, and answered as archived`, async () => {
		const portal = await portalWithGroups();
		await portal.post(archiveOne, {});

		const answer = await portal.post(
			groupPath(kind, { number: 1, action: "edit" }),
			{
				title: "Renamed",
			},
		);

		assert.equal(answer.body[key].title, "Renamed");
		assert.equal(answer.body[key].state, "archived");
	});

	test(`the project's answer leaves an archived ${key} out of its ${plural}`, async () => {
		const portal = await portalWithGroups();
		await portal.post(archiveOne, {});

		const { body } = await portal.get("/projects/AP");

		assert.deepEqual(numbersOf(body[plural]), [2]);
	});

	test(`a work item placed in an archived ${key} is refused with 409 and its line`, async () => {
		const portal = await portalWithGroups();
		await portal.post(archiveOne, {});

		const answer = await portal.post("/projects/AP/items/AP-1/place", {
			[key]: 1,
		});

		assert.deepEqual(answer, {
			status: 409,
			body: { refusal: `${heading} 1 is archived: restore it first.` },
		});
	});

	test(`a work item created in an archived ${key} is refused with 409, and is not created`, async () => {
		const portal = await portalWithGroups();
		await portal.post(archiveOne, {});
		const before = await eventsOf(portal);

		const answer = await portal.post("/projects/AP/items", {
			kind: "task",
			title: "A task",
			description: "",
			[key]: 1,
		});

		assert.equal(answer.status, 409);
		assert.equal(
			answer.body.refusal,
			`${heading} 1 is archived: restore it first.`,
		);
		assert.deepEqual(await eventsOf(portal), before);
	});

	test(`a work item's own answer names its archived ${key} with archived true`, async () => {
		const portal = await portalWithGroups();
		await archiveGroupsOne(portal);

		const { body } = await portal.get("/projects/AP/items/AP-1");

		assert.deepEqual(body[key], {
			number: 1,
			title: `${heading} 1`,
			archived: true,
		});
	});

	test(`a work item's own answer names a ${key} that is not archived without the field`, async () => {
		const portal = await portalWithGroups();
		await finishInGroupsOne(portal, "AP-1");

		const { body } = await portal.get("/projects/AP/items/AP-1");

		assert.deepEqual(body[key], { number: 1, title: `${heading} 1` });
	});

	test(`the Activity's rows of finished today name an archived ${key} with its title`, async () => {
		const portal = await portalWithGroups();
		await archiveGroupsOne(portal);

		const { body } = await portal.get("/projects/AP/activity");

		assert.deepEqual(body.work.doneToday[0][key], {
			number: 1,
			title: `${heading} 1`,
		});
	});

	test(`the feed names the archiving and the bringing back of ${key} 1, with its title`, async () => {
		const portal = await portalWithGroups();
		await portal.post(archiveOne, { session: 1 });
		await portal.post(restoreOne, {});

		const { body } = await portal.get("/projects/AP/activity");

		assert.deepEqual(
			body.feed
				.slice(0, 2)
				.map(
					({
						at: _at,
						sessionName: _name,
						...entry
					}: {
						at: string;
						sessionName?: string;
					}) => entry,
				),
			[
				{ what: `${key}-restored`, [key]: 1, [`${key}Title`]: `${heading} 1` },
				{
					what: `${key}-archived`,
					session: 1,
					[key]: 1,
					[`${key}Title`]: `${heading} 1`,
				},
			],
		);
	});
}

// Rules of one kind alone

test("an archived work item in an archived slice is not brought back, with 409 and its line", async () => {
	const portal = await portalWithGroups();
	await archiveGroupsOne(portal);
	const before = await eventsOf(portal);

	const answer = await portal.post("/projects/AP/items/AP-2/restore", {
		session: 1,
	});

	assert.deepEqual(answer, {
		status: 409,
		body: {
			refusal:
				"AP-2 is in slice 1, which is archived: take it out or restore slice 1 first.",
		},
	});
	assert.deepEqual(await eventsAfter(portal, before), [
		{ kind: "session-seen", actor: bySessionOne },
	]);
});

test("a work item that does not exist is refused before an archived slice would be", async () => {
	const portal = await portalWithGroups();
	await archiveGroupsOne(portal);

	const answer = await portal.post("/projects/AP/items/AP-9/restore", {});

	assert.equal(answer.status, 404);
});

test("an order of the slices that names an archived slice is refused with 400, the slice under Not a slice", async () => {
	const portal = await portalWithGroups();
	await portal.post("/projects/AP/slices/1/archive", {});

	const answer = await portal.post("/projects/AP/slice-order", {
		slices: [2, 1],
	});

	assert.deepEqual(answer, {
		status: 400,
		body: {
			refusal:
				"The order must name every slice of the project that is not archived, once. Not a slice: 1.",
		},
	});
});

test("an order of the slices that leaves the archived one out is taken", async () => {
	const portal = await portalWithGroups();
	await portal.post("/projects/AP/slices/1/archive", {});

	const answer = await portal.post("/projects/AP/slice-order", { slices: [2] });

	assert.deepEqual(numbersOf(answer.body.slices), [2]);
});

test("a slice brought back goes last in the list of the slices", async () => {
	const portal = await portalWithGroups();
	await portal.post("/projects/AP/slices", {
		title: "Slice 3",
		description: "",
	});
	await portal.post("/projects/AP/slices/1/archive", {});

	await portal.post("/projects/AP/slices/1/restore", {});

	const { body } = await portal.get("/projects/AP/slices");
	assert.deepEqual(numbersOf(body.slices), [2, 3, 1]);
});

test("the project's answer names the archived slices of the recently done, by number and title", async () => {
	const portal = await portalWithGroups();
	await archiveGroupsOne(portal);

	const { body } = await portal.get("/projects/AP");

	assert.deepEqual(body.archivedSlices, [{ number: 1, title: "Slice 1" }]);
});

test("the project's answer has no archivedSlices when no recently done work item is in an archived slice", async () => {
	const portal = await portalWithGroups();
	await finishInGroupsOne(portal, "AP-1");
	await portal.post("/projects/AP/items/AP-1/place", { slice: 2 });
	await portal.post("/projects/AP/slices/1/archive", {});

	const { body } = await portal.get("/projects/AP");

	assert.equal("archivedSlices" in body, false);
});

test("the project's archivedSlices are in the order of their numbers, each once", async () => {
	const portal = await portalWithGroups();
	await finishInGroupsOne(portal, "AP-1");
	await portal.post("/projects/AP/items/AP-1/place", { slice: 2 });
	await finishInGroupsOne(portal, "AP-2");
	await portal.post("/projects/AP/items", {
		kind: "task",
		title: "A third task",
		description: "",
		slice: 2,
	});
	await portal.post("/projects/AP/items/AP-3/claim", { session: 1 });
	await portal.post("/projects/AP/items/AP-3/finish", { session: 1 });
	for (const slice of [2, 1]) {
		await portal.post(`/projects/AP/slices/${slice}/archive`, {});
	}

	const { body } = await portal.get("/projects/AP");

	assert.deepEqual(numbersOf(body.archivedSlices), [1, 2]);
});

test("a slice's answer names its work items' archived epic with its title", async () => {
	const portal = await portalWithGroups();
	await archiveGroupsOne(portal);
	await portal.post("/projects/AP/slices/1/restore", {});

	const { body } = await portal.get("/projects/AP/slices/1");

	assert.deepEqual(body.epics, [{ number: 1, title: "Epic 1" }]);
});

test("an epic's slices are in the slices' order, and the archived ones after them in the order of their numbers", async () => {
	const portal = await portalWithGroups();
	for (const title of ["Slice 3", "Slice 4"]) {
		await portal.post("/projects/AP/slices", { title, description: "" });
	}
	await portal.post("/projects/AP/slice-order", { slices: [4, 3, 2, 1] });
	for (const slice of [1, 2, 3, 4]) {
		const { body } = await portal.post("/projects/AP/items", {
			kind: "task",
			title: `In slice ${slice}`,
			description: "",
			slice,
			epic: 1,
		});
		await portal.post(`/projects/AP/items/${body.item.id}/claim`, {
			session: 1,
		});
		await portal.post(`/projects/AP/items/${body.item.id}/finish`, {
			session: 1,
		});
	}
	for (const slice of [3, 1]) {
		await portal.post(`/projects/AP/slices/${slice}/archive`, {});
	}

	const { body } = await portal.get("/projects/AP/epics/1");

	assert.deepEqual(numbersOf(body.slices), [4, 2, 1, 3]);
});

test("archiving a slice of one project leaves another project's slice of that number alone", async () => {
	const portal = await portalWithGroups();

	await portal.post("/projects/AP/slices/1/archive", {});

	const { body } = await portal.get("/projects/XY/slices");
	assert.deepEqual(numbersOf(body.slices), [1]);
});
