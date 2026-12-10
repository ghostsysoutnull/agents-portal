import assert from "node:assert/strict";
import {
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { type TestContext, test } from "node:test";
import type { Hono } from "hono";
import type { PortalEnv } from "../../src/api/portal-env.ts";
import { assembleApp, assembleRecord } from "../../src/main.ts";
import { portalFolder } from "../../src/settings.ts";
import { eventKinds, noon, type Page, Portal } from "./portal.ts";

// The folder of this code, worked out apart from the portal's own way.
const THIS_FOLDER = resolve(import.meta.dirname, "../..");

const GUIDE_IN_FOLDER = "docs/setup/setup-guide.md";

const ANOTHER_PORT = 4271;

// A portal listening on a port and running from a folder of a test's own,
// called directly, with the lines it logs.
class PlacedPortal {
	readonly #app: Hono<PortalEnv>;
	readonly #origin: string;
	readonly #loggedLines: string[] = [];

	constructor(port: number, folder: string) {
		const clock = { now: () => noon };
		this.#app = assembleApp({
			record: assembleRecord(new DatabaseSync(":memory:"), clock),
			allowedHosts: [`127.0.0.1:${port}`],
			clock,
			timeZone: "UTC",
			output: { print: (line) => this.#loggedLines.push(line) },
			port,
			folder,
		});
		this.#origin = `http://127.0.0.1:${port}`;
	}

	async getGuide(): Promise<Page> {
		const response = await this.#app.request(`${this.#origin}/setup`);
		return {
			status: response.status,
			contentType: response.headers.get("content-type") ?? "",
			text: await response.text(),
		};
	}

	loggedLines(): readonly string[] {
		return [...this.#loggedLines];
	}
}

// A folder of its own, removed when the test ends.
function newFolder(context: TestContext, prefix = "portal-"): string {
	const folder = mkdtempSync(join(tmpdir(), prefix));
	context.after(() => rmSync(folder, { recursive: true, force: true }));
	return folder;
}

function writeGuide(folder: string, text: string): void {
	mkdirSync(join(folder, "docs/setup"), { recursive: true });
	writeFileSync(join(folder, GUIDE_IN_FOLDER), text);
}

// A portal on another port, run from a new folder that holds the guide given.
function portalWithGuide(context: TestContext, text: string): PlacedPortal {
	const folder = newFolder(context);
	writeGuide(folder, text);
	return new PlacedPortal(ANOTHER_PORT, folder);
}

test("the setup guide is answered with 200 as plain text in UTF-8", async () => {
	const portal = new Portal();

	const guide = await portal.getPage("/setup");

	assert.equal(guide.status, 200);
	assert.equal(guide.contentType, "text/plain; charset=utf-8");
});

test("the guide of this repository holds both words the portal fills in", () => {
	const text = readFileSync(join(THIS_FOLDER, GUIDE_IN_FOLDER), "utf8");

	assert.ok(text.includes("{portal}"));
	assert.ok(text.includes("{folder}"));
});

test("the guide of this repository is answered with no {portal} and no {folder} left", async () => {
	const portal = new Portal();

	const { text } = await portal.getPage("/setup");

	assert.ok(!text.includes("{portal}"));
	assert.ok(!text.includes("{folder}"));
});

test("the guide names the portal's address and the folder its code runs from", async () => {
	const portal = new Portal();

	const { text } = await portal.getPage("/setup");

	assert.ok(
		text.includes(
			`This guide came from the portal at \`http://127.0.0.1:4270\`, whose folder on this machine is\n\`${THIS_FOLDER}\`.`,
		),
	);
});

test("the folder is put in with no slash at its end, so no path has two", async () => {
	const portal = new Portal();

	const { text } = await portal.getPage("/setup");

	assert.ok(text.includes(`"${THIS_FOLDER}/templates/settings.json"`));
	assert.ok(!text.includes("//templates"));
});

test("a command names the folder inside double quotes", async () => {
	const portal = new Portal();

	const { text } = await portal.getPage("/setup");

	assert.ok(
		text.includes(
			`python3 "${THIS_FOLDER}/templates/repository-script.py" install`,
		),
	);
});

test("the guide installs the worktree script from the portal's folder", async () => {
	const portal = new Portal();

	const { text } = await portal.getPage("/setup");

	assert.ok(
		text.includes(
			`python3 "${THIS_FOLDER}/templates/worktree-script.py" install`,
		),
	);
});

test("the guide's steps run from 1 to 9 in order, the worktree script's before telling the human", () => {
	const text = readFileSync(join(THIS_FOLDER, GUIDE_IN_FOLDER), "utf8");

	const steps = text.match(/^## \d+\. .+$/gm) ?? [];

	assert.deepEqual(steps.slice(-3), [
		"## 7. Install the repository script",
		"## 8. Install the worktree script",
		"## 9. Tell the human",
	]);
	assert.deepEqual(
		steps.map((step) => Number.parseInt(step.slice(3), 10)),
		[1, 2, 3, 4, 5, 6, 7, 8, 9],
	);
});

test("the guide of this repository from a portal on another port names only that portal", async () => {
	const portal = new PlacedPortal(ANOTHER_PORT, THIS_FOLDER);

	const { text } = await portal.getGuide();

	assert.ok(text.includes("http://127.0.0.1:4271"));
	assert.ok(!text.includes("4270"));
});

test("the guide of this repository registers the MCP server in its own text, with the address of the portal that serves it", async () => {
	const portal = new PlacedPortal(ANOTHER_PORT, THIS_FOLDER);

	const { text } = await portal.getGuide();

	assert.ok(text.includes('"url": "http://127.0.0.1:4271/mcp/THE-KEY"'));
	assert.ok(!text.includes("templates/mcp.json"));
});

test("the portal's folder is the folder of this code with no slash at its end", () => {
	assert.equal(portalFolder(), THIS_FOLDER);
});

test("a portal on another port and from another folder serves a guide of its own", async (context) => {
	const folder = newFolder(context);
	writeGuide(folder, "Portal {portal}, folder {folder}.\n");
	const portal = new PlacedPortal(ANOTHER_PORT, folder);

	const { text } = await portal.getGuide();

	assert.equal(text, `Portal http://127.0.0.1:4271, folder ${folder}.\n`);
});

test("every {portal} and every {folder} of the guide is filled in", async (context) => {
	const folder = newFolder(context);
	writeGuide(folder, "{portal}{portal} {folder}\n{folder}");
	const portal = new PlacedPortal(ANOTHER_PORT, folder);

	const { text } = await portal.getGuide();

	assert.equal(
		text,
		`http://127.0.0.1:4271http://127.0.0.1:4271 ${folder}\n${folder}`,
	);
});

test("no other word in braces is filled in", async (context) => {
	const written =
		'{key} {"key":"THE-KEY","name":"The name"} { portal } {Portal} {FOLDER} {portal-address}';
	const portal = portalWithGuide(context, written);

	const { text } = await portal.getGuide();

	assert.equal(text, written);
});

test("a folder whose name holds $& and {portal} is put in as it is written", async (context) => {
	const folder = newFolder(context, "setup $& {portal}-");
	writeGuide(folder, "{folder}");
	const portal = new PlacedPortal(ANOTHER_PORT, folder);

	const { text } = await portal.getGuide();

	assert.equal(text, folder);
});

test("an empty guide is answered empty", async (context) => {
	const portal = portalWithGuide(context, "");

	const guide = await portal.getGuide();

	assert.equal(guide.status, 200);
	assert.equal(guide.text, "");
});

test("the guide is read again at each request", async (context) => {
	const folder = newFolder(context);
	writeGuide(folder, "The first guide.");
	const portal = new PlacedPortal(ANOTHER_PORT, folder);
	await portal.getGuide();
	writeGuide(folder, "The second guide.");

	const { text } = await portal.getGuide();

	assert.equal(text, "The second guide.");
});

test("a guide that is answered logs no line", async (context) => {
	const portal = portalWithGuide(context, "A guide.");

	await portal.getGuide();

	assert.deepEqual(portal.loggedLines(), []);
});

test("a guide that cannot be read is refused with 500 in one line of JSON that names the file", async (context) => {
	const folder = newFolder(context);
	const portal = new PlacedPortal(ANOTHER_PORT, folder);

	const guide = await portal.getGuide();

	assert.equal(guide.status, 500);
	assert.equal(guide.contentType, "application/json");
	assert.deepEqual(JSON.parse(guide.text), {
		refusal: `The portal cannot read its setup guide ${folder}/docs/setup/setup-guide.md (ENOENT): check that the file is in the portal's folder and can be read.`,
	});
});

test("a guide that cannot be read is logged with its refusal", async (context) => {
	const folder = newFolder(context);
	const portal = new PlacedPortal(ANOTHER_PORT, folder);

	await portal.getGuide();

	assert.deepEqual(portal.loggedLines(), [
		`12:00:00 GET /setup 500 The portal cannot read its setup guide ${folder}/docs/setup/setup-guide.md (ENOENT): check that the file is in the portal's folder and can be read.`,
	]);
});

test("the setup guide changes nothing of the record", async () => {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });
	const before = await eventKinds(portal, "AP");

	await portal.getPage("/setup");

	assert.deepEqual(await eventKinds(portal, "AP"), before);
});

test("the setup guide is at the root, not under /api", async () => {
	const portal = new Portal();

	const answer = await portal.get("/setup");

	assert.equal(answer.status, 404);
});

test("the setup guide answers only the portal's own host", async () => {
	const portal = new Portal();

	const guide = await portal.getPage("/setup", "http://example.com:4270");

	assert.equal(guide.status, 403);
});
