import assert from "node:assert/strict";
import { test } from "node:test";
import { type Portal, portalWithTwoSessions } from "./portal.ts";

const ENGINE = "https://github.com/ada/engine";
const FORK = "https://github.com/grace/engine";

// The four answers that carry the repository's web address, of AP.
const ANSWERS = [
	["the project's", "/projects/AP"],
	["a work item's", "/projects/AP/items/AP-1"],
	["a slice's", "/projects/AP/slices/1"],
	["an epic's", "/projects/AP/epics/1"],
] as const;

// The portal of portalWithTwoSessions, with the slice 1 and the epic 1 of AP.
async function portalWithSliceAndEpic(): Promise<Portal> {
	const portal = await portalWithTwoSessions();
	const newGroup = { title: "A thing", description: "" };
	await portal.post("/projects/AP/slices", newGroup);
	await portal.post("/projects/AP/epics", newGroup);
	return portal;
}

async function sendRemotes(
	portal: Portal,
	remotes: readonly object[],
	project = "AP",
): Promise<void> {
	const { status } = await portal.post(`/projects/${project}/repository`, {
		commits: [],
		branches: [],
		remotes,
	});
	assert.equal(status, 200, "the state is taken");
}

for (const [whose, path] of ANSWERS) {
	test(`${whose} answer has the web address of origin as repositoryWeb`, async () => {
		const portal = await portalWithSliceAndEpic();
		await sendRemotes(portal, [
			{ name: "fork", web: FORK },
			{ name: "origin", web: ENGINE },
		]);

		const { body } = await portal.get(path);

		assert.equal(body.repositoryWeb, ENGINE);
	});

	test(`${whose} answer has the first remote by name when there is no origin`, async () => {
		const portal = await portalWithSliceAndEpic();
		await sendRemotes(portal, [
			{ name: "upstream", web: ENGINE },
			{ name: "fork", web: FORK },
		]);

		const { body } = await portal.get(path);

		assert.equal(body.repositoryWeb, FORK);
	});

	test(`${whose} answer leaves out repositoryWeb while the project has no remote`, async () => {
		const portal = await portalWithSliceAndEpic();

		const { body } = await portal.get(path);

		assert.equal("repositoryWeb" in body, false);
	});

	test(`${whose} answer leaves out repositoryWeb when only another project has a remote`, async () => {
		const portal = await portalWithSliceAndEpic();
		await sendRemotes(portal, [{ name: "origin", web: ENGINE }], "XY");

		const { body } = await portal.get(path);

		assert.equal("repositoryWeb" in body, false);
	});

	test(`${whose} answer leaves out repositoryWeb once every remote is gone`, async () => {
		const portal = await portalWithSliceAndEpic();
		await sendRemotes(portal, [{ name: "origin", web: ENGINE }]);
		await sendRemotes(portal, []);

		const { body } = await portal.get(path);

		assert.equal("repositoryWeb" in body, false);
	});
}

test("a work item of another project has its own project's repositoryWeb", async () => {
	const portal = await portalWithSliceAndEpic();
	await sendRemotes(portal, [{ name: "origin", web: ENGINE }]);
	await sendRemotes(portal, [{ name: "origin", web: FORK }], "XY");

	const { body } = await portal.get("/projects/XY/items/XY-1");

	assert.equal(body.repositoryWeb, FORK);
});
