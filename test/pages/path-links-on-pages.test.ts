import assert from "node:assert/strict";
import { test } from "node:test";
import { type Portal, portalWithTwoSessions } from "../api/portal.ts";

const ENGINE = "https://github.com/ada/engine";

const PATH = "docs/design/pages.md";

const LINK = `<a href="${ENGINE}/blob/HEAD/${PATH}" rel="noreferrer">${PATH}</a>`;

const ITEM_PAGE = "/projects/AP/items/AP-3";

// The portal of portalWithTwoSessions, with origin on GitHub when asked.
async function portalWithRemote(hasRemote: boolean): Promise<Portal> {
	const portal = await portalWithTwoSessions();
	const remotes = hasRemote ? [{ name: "origin", web: ENGINE }] : [];
	await portal.post("/projects/AP/repository", {
		commits: [],
		branches: [],
		remotes,
	});
	return portal;
}

// AP-3, a task whose title and description are given.
async function createTask(
	portal: Portal,
	{ title = "A task", description = "" },
): Promise<void> {
	const { status } = await portal.post("/projects/AP/items", {
		kind: "task",
		title,
		description,
	});
	assert.equal(status, 200, "the task is created");
}

async function pageText(portal: Portal, path: string): Promise<string> {
	const { text } = await portal.getPage(path);
	return text;
}

test("a path in a work item's description is linked to its file on GitHub", async () => {
	const portal = await portalWithRemote(true);
	await createTask(portal, { description: `The first line.\n\nMore: ${PATH}` });

	const page = await pageText(portal, ITEM_PAGE);

	assert.ok(page.includes(LINK));
});

test("a path in a code span of a description is linked inside the code", async () => {
	const portal = await portalWithRemote(true);
	await createTask(portal, { description: `See \`${PATH}\` first.` });

	const page = await pageText(portal, ITEM_PAGE);

	assert.ok(page.includes(`See <code>${LINK}</code> first.`));
});

test("a path in an entry with a subject is linked after the subject", async () => {
	const portal = await portalWithRemote(true);
	await createTask(portal, {
		description: `The first line.\n\nIncludes:\n- Design: the rules of ${PATH}.`,
	});

	const page = await pageText(portal, ITEM_PAGE);

	assert.ok(page.includes(`<strong>Design:</strong> the rules of ${LINK}.`));
});

test("a path in a note is linked", async () => {
	const portal = await portalWithRemote(true);
	await createTask(portal, {});
	await portal.post(`${ITEM_PAGE}/note`, {
		text: `Next: read ${PATH}.`,
	});

	const page = await pageText(portal, ITEM_PAGE);

	assert.ok(page.includes(`Next: read ${LINK}.`));
});

test("a path in the closing note is linked", async () => {
	const portal = await portalWithRemote(true);
	await createTask(portal, {});
	await portal.post(`${ITEM_PAGE}/claim`, { session: 1 });
	await portal.post(`${ITEM_PAGE}/finish`, {
		session: 1,
		closingNote: `It is done.\n\nMore: ${PATH}.`,
	});

	const page = await pageText(portal, ITEM_PAGE);

	assert.ok(page.includes(`<p>${LINK}.</p>`));
});

test("a path in a finding's text is linked", async () => {
	const portal = await portalWithRemote(true);
	await createTask(portal, {});
	const { status } = await portal.post(`${ITEM_PAGE}/finding`, {
		foundBy: "reviewer",
		text: `The rule of ${PATH} is not kept.`,
		countsAgainst: "main",
	});
	assert.equal(status, 200, "the finding is recorded");

	const page = await pageText(portal, ITEM_PAGE);

	assert.ok(
		page.includes(`<td class="text">The rule of ${LINK} is not kept.</td>`),
	);
});

test("a path in a work item's title is not linked", async () => {
	const portal = await portalWithRemote(true);
	await createTask(portal, { title: `Read ${PATH}` });

	const page = await pageText(portal, ITEM_PAGE);

	assert.ok(page.includes(`Read ${PATH}`));
	assert.ok(!page.includes(LINK));
});

test("with no remote, a path in a description is text", async () => {
	const portal = await portalWithRemote(false);
	await createTask(portal, { description: `See \`${PATH}\` first.` });

	const page = await pageText(portal, ITEM_PAGE);

	assert.ok(page.includes(`See <code>${PATH}</code> first.`));
});

for (const [kind, groups] of [
	["slice", "slices"],
	["epic", "epics"],
] as const) {
	test(`a path in a ${kind}'s description is linked`, async () => {
		const portal = await portalWithRemote(true);
		await portal.post(`/projects/AP/${groups}`, {
			title: "A thing",
			description: `A thing.\n\nMore: ${PATH}`,
		});

		const page = await pageText(portal, `/projects/AP/${groups}/1`);

		assert.ok(page.includes(LINK));
	});

	test(`with no remote, a path in a ${kind}'s description is text`, async () => {
		const portal = await portalWithRemote(false);
		await portal.post(`/projects/AP/${groups}`, {
			title: "A thing",
			description: `A thing.\n\nMore: ${PATH}`,
		});

		const page = await pageText(portal, `/projects/AP/${groups}/1`);

		assert.ok(page.includes(`<p>${PATH}</p>`));
	});
}

// AP's last handoff, by session 1, with the sections given.
async function handOff(
	portal: Portal,
	sections: { done: string; left: string; learned: string },
): Promise<void> {
	const { status } = await portal.post("/projects/AP/sessions/1/handoff", {
		...sections,
		itemsDone: [],
		itemsLeft: [],
	});
	assert.equal(status, 200, "the handoff is taken");
}

test("a path in each section of the last handoff is linked, and its backticks are text", async () => {
	const portal = await portalWithRemote(true);
	await handOff(portal, {
		done: `- Done: \`${PATH}\` has a new section.`,
		left: `- Next: read ${PATH}.`,
		learned: `A paragraph on ${PATH}`,
	});

	const page = await pageText(portal, "/projects/AP");

	assert.ok(page.includes(`<li>Done: \`${LINK}\` has a new section.</li>`));
	assert.ok(page.includes(`<li>Next: read ${LINK}.</li>`));
	assert.ok(page.includes(`<p class="text">A paragraph on ${LINK}</p>`));
});

test("with no remote, a path in the last handoff is text", async () => {
	const portal = await portalWithRemote(false);
	await handOff(portal, {
		done: `- Done: ${PATH}.`,
		left: "- Nothing.",
		learned: "- Nothing.",
	});

	const page = await pageText(portal, "/projects/AP");

	assert.ok(page.includes(`<li>Done: ${PATH}.</li>`));
});
