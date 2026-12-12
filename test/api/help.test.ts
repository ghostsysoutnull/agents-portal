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
import { type TestContext, test } from "node:test";
import { HELP_PAGES } from "../../src/api/help-pages.ts";
import { eventKinds, Portal } from "./portal.ts";

const THIS_FOLDER = resolve(import.meta.dirname, "../..");

const NEW_PROJECT = {
	name: "new-project",
	title: "A new project on the portal",
};

// A folder of its own, removed when the test ends.
function newFolder(context: TestContext): string {
	const folder = mkdtempSync(join(tmpdir(), "portal-help-"));
	context.after(() => rmSync(folder, { recursive: true, force: true }));
	return folder;
}

function writeDoc(folder: string, doc: string): void {
	mkdirSync(join(folder, "docs/help"), { recursive: true });
	writeFileSync(join(folder, "docs/help/new-project.md"), doc);
}

function docOf(name: string): string {
	return readFileSync(join(THIS_FOLDER, `docs/help/${name}.md`), "utf8");
}

test("the list of the help pages is answered in its order, each with its name and its title", async () => {
	const portal = new Portal();

	const { status, body } = await portal.get("/help");

	assert.equal(status, 200);
	assert.deepEqual(body, { pages: [NEW_PROJECT] });
});

test("a help page is answered with its name, its title and its text, and the list", async () => {
	const portal = new Portal();

	const { status, body } = await portal.get("/help/new-project");

	assert.equal(status, 200);
	assert.deepEqual(body.pages, [NEW_PROJECT]);
	assert.equal(body.page.name, "new-project");
	assert.equal(body.page.title, "A new project on the portal");
	assert.equal(body.page.text, docOf("new-project"));
});

test("{portal} and {folder} of a help doc are filled in in one pass, and any other word in braces stays", async (context) => {
	const folder = newFolder(context);
	writeDoc(
		folder,
		"# T\n\n{portal} {folder} {key} {Portal} {portal}{portal}\n",
	);
	const portal = new Portal(undefined, { folder });

	const { body } = await portal.get("/help/new-project");

	assert.equal(
		body.page.text,
		`# T\n\nhttp://127.0.0.1:4270 ${folder} {key} {Portal} http://127.0.0.1:4270http://127.0.0.1:4270\n`,
	);
});

test("a help doc is read again at each call", async (context) => {
	const folder = newFolder(context);
	writeDoc(folder, "# T\n\nThe first.\n");
	const portal = new Portal(undefined, { folder });
	await portal.get("/help/new-project");
	writeDoc(folder, "# T\n\nThe second.\n");

	const { body } = await portal.get("/help/new-project");

	assert.equal(body.page.text, "# T\n\nThe second.\n");
});

test("a name that is not in the list is an address that is not there, whether it is written, not written yet or a path", async () => {
	const portal = new Portal();

	for (const name of [
		"nope",
		"setting-up",
		"..%2Fsetup%2Fsetup-guide",
		"new-project.md",
		"NEW-PROJECT",
	]) {
		const { status, body } = await portal.get(`/help/${name}`);

		assert.equal(status, 404, name);
		assert.match(
			body.refusal,
			/^There is no address GET \/api\/help\/.+: check the method and the path\.$/,
			name,
		);
	}
});

test("a doc that cannot be read is refused with 500 and a line that names the file and the reason, and the list is answered still", async (context) => {
	const folder = newFolder(context);
	const portal = new Portal(undefined, { folder });

	const page = await portal.get("/help/new-project");
	const list = await portal.get("/help");

	assert.equal(page.status, 500);
	assert.deepEqual(page.body, {
		refusal: `The portal cannot read its help page ${folder}/docs/help/new-project.md (ENOENT): check that the file is in the portal's folder and can be read.`,
	});
	assert.equal(list.status, 200);
});

test("a help page needs no project and reads no event of the record", async () => {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });
	const before = await eventKinds(portal, "AP");

	await portal.get("/help");
	await portal.get("/help/new-project");
	await portal.getPage("/help");

	assert.deepEqual(await eventKinds(portal, "AP"), before);
});

test("/help leads to the first help page with 302, on a portal with no project too", async () => {
	const portal = new Portal();

	const response = await portal.respondTo("/help");

	assert.equal(response.status, 302);
	assert.equal(response.headers.get("location"), "/help/new-project");
});

test("every name of the list has a doc whose first line is its title and whose first block after it is a paragraph", () => {
	for (const { name, title } of HELP_PAGES) {
		const [firstLine, ...rest] = docOf(name).split("\n");
		const firstBlock = rest.join("\n").trim().split("\n\n")[0] ?? "";

		assert.equal(firstLine, `# ${title}`, name);
		assert.ok(
			!/^(\||- |## |```)/.test(firstBlock),
			`${name}: its first block is a paragraph`,
		);
	}
});

test("every address that a help doc writes after {portal} is one the app answers", async () => {
	const portal = new Portal();
	const written = HELP_PAGES.flatMap(({ name }) =>
		[...docOf(name).matchAll(/\{portal\}(\/[^\s`)"]*)/g)].map(
			([, address]) => address ?? "",
		),
	);

	for (const address of written) {
		const response = await portal.respondTo(address);

		assert.notEqual(response.status, 404, address);
	}
});
