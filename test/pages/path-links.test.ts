import assert from "node:assert/strict";
import { test } from "node:test";
import { NO_PATH_LINKS, pathLinksTo } from "../../src/pages/path-links.ts";

const ENGINE = "https://github.com/ada/engine";

// The text as a page shows it, with the paths linked to the engine.
function shown(text: string): string {
	return pathLinksTo(ENGINE).render(text).toString();
}

function linkTo(path: string): string {
	return `<a href="${ENGINE}/blob/HEAD/${path}" rel="noreferrer">${path}</a>`;
}

// The paths that are linked in the text, in their order.
function linkedPaths(text: string): string[] {
	return [...shown(text).matchAll(/<a [^>]*>([^<]*)<\/a>/g)].map(
		([, path]) => path ?? "",
	);
}

test("a path is linked to its file on the repository's default branch, with the path as written and no referrer", () => {
	const text = shown("See docs/design/pages.md for it");

	assert.equal(text, `See ${linkTo("docs/design/pages.md")} for it`);
});

test("a path whose first part starts with a dot is linked", () => {
	assert.deepEqual(linkedPaths(".claude/agents/developer.md"), [
		".claude/agents/developer.md",
	]);
});

test("a path of two parts is linked", () => {
	assert.deepEqual(linkedPaths("src/x.ts"), ["src/x.ts"]);
});

test("a path followed by a colon and a line number is linked without them", () => {
	const text = shown("src/pages/x.ts:12");

	assert.equal(text, `${linkTo("src/pages/x.ts")}:12`);
});

test("a full stop after a path ends the sentence, and is not linked", () => {
	const text = shown("It is in docs/design/pages.md.");

	assert.equal(text, `It is in ${linkTo("docs/design/pages.md")}.`);
});

test("a last part with more than one dot is linked whole", () => {
	assert.deepEqual(linkedPaths("test/pages/path-links.test.ts"), [
		"test/pages/path-links.test.ts",
	]);
});

test("each path of a text is linked, the first and the last", () => {
	assert.deepEqual(linkedPaths("docs/a.md and docs/b.md, then src/c.ts"), [
		"docs/a.md",
		"docs/b.md",
		"src/c.ts",
	]);
});

test("a path on each line of a text is linked", () => {
	assert.deepEqual(linkedPaths("docs/a.md\nsrc/b.ts\n"), [
		"docs/a.md",
		"src/b.ts",
	]);
});

test("a path in brackets, quotes or after a comma is linked", () => {
	assert.deepEqual(linkedPaths('(docs/a.md), "docs/b.md",docs/c.md'), [
		"docs/a.md",
		"docs/b.md",
		"docs/c.md",
	]);
});

test("a word that meets every rule, such as Hono/Node.js, is linked", () => {
	assert.deepEqual(linkedPaths("Hono/Node.js"), ["Hono/Node.js"]);
});

// Each text in which no path is linked, by the reason.
const NOT_LINKED: ReadonlyArray<readonly [string, string]> = [
	["a name with no /", "CLAUDE.md"],
	["a folder, with no extension", "docs/design/samples"],
	["a part that is a pattern", "src/pages/*.ts"],
	["two words", "and/or"],
	["two ids", "AP-48/AP-49"],
	["a path from the current folder", "./docs/x.md"],
	["a path from the folder above", "../x/y.md"],
	["a part that is a dot", "docs/./x.md"],
	["a part that is two dots", "docs/../x.md"],
	["an empty part", "docs//x.md"],
	["a first part with a dot inside it", "example.com/index.html"],
	["an address with no scheme", "github.com/o/r/x.md"],
	["a web address", "https://example.com/docs/x.md"],
	["a web address's query", "https://example.com/?file=docs/x.md"],
	["a REST address", "/api/projects/AP/x.json"],
	["a home folder", "~/.cache/x.json"],
	["a variable", "$HOME/.nvm/nvm.sh"],
	["a path after an @", "user@docs/x.md"],
	["a path after an =", "file=docs/x.md"],
	["a path after a #", "#docs/x.md"],
	["a path after an &", "&docs/x.md"],
	["a path after a %", "%docs/x.md"],
	["a path after a ?", "?docs/x.md"],
	["an extension that starts with a digit", "docs/x.1md"],
	["a name that goes on with a dash", "docs/x.md-old"],
	["a name that goes on with an underscore", "docs/x.md_old"],
	["a name that goes on with a /", "docs/x.md/y"],
	["a text of whitespace alone", " \t "],
	["an empty text", ""],
];

for (const [reason, text] of NOT_LINKED) {
	test(`no path is linked in ${reason}: ${JSON.stringify(text)}`, () => {
		assert.deepEqual(linkedPaths(text), []);
	});
}

test("a letter other than A to Z directly before a path does not keep it from being linked", () => {
	assert.deepEqual(linkedPaths("édocs/x.md"), ["docs/x.md"]);
});

test("the text around a path is escaped", () => {
	const text = shown("<b>docs/a.md</b> & more");

	assert.equal(text, `&lt;b&gt;${linkTo("docs/a.md")}&lt;/b&gt; &amp; more`);
});

test("with no repository, a path is text, escaped", () => {
	const text = pathLinksTo(undefined).render("<docs/a.md>").toString();

	assert.equal(text, "&lt;docs/a.md&gt;");
});

test("with no links, a path is text, escaped", () => {
	const text = NO_PATH_LINKS.render("<docs/a.md>").toString();

	assert.equal(text, "&lt;docs/a.md&gt;");
});

// Each repository web address that is not a repository on GitHub.
const NOT_GITHUB: ReadonlyArray<readonly [string, string]> = [
	["another host", "https://gitlab.com/ada/engine"],
	["http://", "http://github.com/ada/engine"],
	["an owner alone", "https://github.com/ada"],
	["a path after the repository", "https://github.com/ada/engine/tree/main"],
	["a / at its end", "https://github.com/ada/engine/"],
	["a repository that is two dots", "https://github.com/ada/.."],
	["an owner that is a dot", "https://github.com/./engine"],
	["a quote in it", 'https://github.com/ada/engine"'],
	["an empty text", ""],
];

for (const [reason, web] of NOT_GITHUB) {
	test(`a repository web of ${reason} links no path`, () => {
		const text = pathLinksTo(web).render("docs/a.md").toString();

		assert.equal(text, "docs/a.md");
	});
}
