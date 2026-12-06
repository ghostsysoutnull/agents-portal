import assert from "node:assert/strict";
import { test } from "node:test";
import { textInParts } from "../../src/pages/text-in-parts.ts";

function shown(...lines: string[]): string {
	return textInParts(lines.join("\n")).toString();
}

// The first part of a text, after a first line.
function partOf(...lines: string[]): string {
	return shown("The first line.", "", ...lines).replace(
		'<p class="first-block">The first line.</p>\n',
		"",
	);
}

test("a text of one line is its first block, shown whole", () => {
	const text = shown("It works now.");

	assert.equal(text, '<p class="first-block">It works now.</p>\n');
});

test("each line of the first block is on a line of its own", () => {
	const text = shown("First line.", "Second line.");

	assert.equal(
		text,
		'<p class="first-block">First line.<br>Second line.</p>\n',
	);
});

test("the first block does not take the rule for lines", () => {
	const text = shown("- Not an entry.");

	assert.equal(text, '<p class="first-block">- Not an entry.</p>\n');
});

test("blank lines at the start and the end of a text are dropped", () => {
	const text = shown("", "  ", "It works now.", "", "");

	assert.equal(text, '<p class="first-block">It works now.</p>\n');
});

test("a line of spaces only parts two blocks as an empty line does", () => {
	const text = shown("It works now.", "   ", "Done: all of it.");

	assert.match(
		text,
		/<\/p>\n<div class="part"><div class="part-label">Done<\/div>/,
	);
});

const LABELS = [
	"You get",
	"Includes",
	"Before it",
	"Left out",
	"More",
	"Seen",
	"Expected",
	"Not known",
	"Done",
	"Checked",
	"Design",
	"Done so far",
	"Next",
	"Watch out",
];

for (const label of LABELS) {
	test(`"${label}:" starts a part headed by its label without its colon`, () => {
		const part = partOf(`${label}: what it holds.`);

		assert.match(
			part,
			new RegExp(
				`^<div class="part( quiet)?"><div class="part-label">${label}</div>\n<p>what it holds\\.</p>\n</div>\n$`,
			),
		);
	});
}

test("the part More is quiet", () => {
	const part = partOf("More: docs/design/pages.md.");

	assert.match(
		part,
		/^<div class="part quiet"><div class="part-label">More<\/div>/,
	);
});

test("a part other than More is not quiet", () => {
	const part = partOf("You get: a page.");

	assert.match(
		part,
		/^<div class="part"><div class="part-label">You get<\/div>/,
	);
});

test("a label with a list under it has no paragraph, then the list", () => {
	const part = partOf("Done:", "- One thing.", "- Another.");

	assert.equal(
		part,
		'<div class="part"><div class="part-label">Done</div>\n<ul><li>One thing.</li>\n<li>Another.</li>\n</ul>\n</div>\n',
	);
});

test("a label with text on its line and a list under it has both", () => {
	const part = partOf("Done: two things.", "- One thing.", "- Another.");

	assert.equal(
		part,
		'<div class="part"><div class="part-label">Done</div>\n<p>two things.</p>\n<ul><li>One thing.</li>\n<li>Another.</li>\n</ul>\n</div>\n',
	);
});

test("a line under a label that is no entry is a paragraph of its own", () => {
	const part = partOf("Done:", "- One thing.", "And a line.");

	assert.match(part, /<\/ul>\n<p class="text">And a line\.<\/p>\n<\/div>/);
});

test("a label is matched as it is written, capitals included", () => {
	const part = partOf("you get: a page.");

	assert.equal(part, '<p class="text">you get: a page.</p>\n');
});

test("a line that looks like a label and is not one of them starts no part", () => {
	const part = partOf("Result: it works.");

	assert.equal(part, '<p class="text">Result: it works.</p>\n');
});

test("a label not followed by a colon and a space starts no part", () => {
	const part = partOf("Done:it works.");

	assert.equal(part, '<p class="text">Done:it works.</p>\n');
});

test("a label followed by its colon at the end of the line starts a part", () => {
	const part = partOf("Next:", "- Build it.");

	assert.match(
		part,
		/^<div class="part"><div class="part-label">Next<\/div>\n<ul>/,
	);
});

test("a label with no colon starts no part", () => {
	const part = partOf("Done it all.");

	assert.equal(part, '<p class="text">Done it all.</p>\n');
});

test("a later block with no label is shown by the rule for lines, all of it", () => {
	const part = partOf("A line.", "- An entry.", "- Another.");

	assert.equal(
		part,
		'<p class="text">A line.</p>\n<ul><li>An entry.</li>\n<li>Another.</li>\n</ul>\n',
	);
});

test("an entry's subject is in bold, with its colon", () => {
	const part = partOf("- Tests: 1,434 tests pass.");

	assert.equal(
		part,
		"<ul><li><strong>Tests:</strong> 1,434 tests pass.</li>\n</ul>\n",
	);
});

test("an entry whose colon comes after 30 characters has no subject", () => {
	const part = partOf(`- ${"x".repeat(31)}: more.`);

	assert.doesNotMatch(part, /<strong>/);
});

test("an entry whose colon comes right after 30 characters has a subject", () => {
	const part = partOf(`- ${"x".repeat(30)}: more.`);

	assert.match(part, /<strong>x{30}:<\/strong> more\./);
});

test("an entry with a full stop before its colon has no subject", () => {
	const part = partOf("- It works. Note: well.");

	assert.equal(part, "<ul><li>It works. Note: well.</li>\n</ul>\n");
});

test("the subject is the part before the first colon and space", () => {
	const part = partOf("- Lead: one: two.");

	assert.match(part, /<li><strong>Lead:<\/strong> one: two\.<\/li>/);
});

test("a line that is no entry has no subject", () => {
	const part = partOf("Tests: all pass.");

	assert.equal(part, '<p class="text">Tests: all pass.</p>\n');
});

test("what stands between two backticks is code, without the backticks", () => {
	const part = partOf("Run `npm test` first.");

	assert.equal(part, '<p class="text">Run <code>npm test</code> first.</p>\n');
});

test("backticks pair from the left of the line", () => {
	const part = partOf("`a` and `b` and `c");

	assert.equal(
		part,
		'<p class="text"><code>a</code> and <code>b</code> and `c</p>\n',
	);
});

test("a backtick with no partner stays as it is", () => {
	const part = partOf("It's a ` mark.");

	assert.equal(part, '<p class="text">It&#39;s a ` mark.</p>\n');
});

test("two backticks with nothing between them stay as they are", () => {
	const part = partOf("An empty `` pair and `code`.");

	assert.equal(
		part,
		'<p class="text">An empty `` pair and <code>code</code>.</p>\n',
	);
});

test("code is read in the first block too", () => {
	const text = shown("Run `npm test`.");

	assert.equal(text, '<p class="first-block">Run <code>npm test</code>.</p>\n');
});

test("code is read in the paragraph after a label", () => {
	const part = partOf("More: `src/pages`.");

	assert.match(part, /<p><code>src\/pages<\/code>\.<\/p>/);
});

test("code is read in a subject and in what follows it", () => {
	const part = partOf("- `npm test`: it passes `all`.");

	assert.match(
		part,
		/<li><strong><code>npm test<\/code>:<\/strong> it passes <code>all<\/code>\.<\/li>/,
	);
});

test("no code runs across the colon of a subject", () => {
	const part = partOf("- Run `a: b` now.");

	assert.match(part, /<li><strong>Run `a:<\/strong> b` now\.<\/li>/);
});

test("the subject is found as the entry is written, backticks included", () => {
	const part = partOf("- `x. y`: z.");

	assert.equal(part, "<ul><li><code>x. y</code>: z.</li>\n</ul>\n");
});

test("markup in a text is escaped everywhere, inside code too", () => {
	const text = shown(
		"A <b> & co.",
		"",
		"Done: <i> & co.",
		"- <u>: & `<s> & x`.",
	);

	assert.doesNotMatch(text, /<[biu]>|<s>/);
	assert.match(text, /A &lt;b&gt; &amp; co\./);
	assert.match(text, /<p>&lt;i&gt; &amp; co\.<\/p>/);
	assert.match(
		text,
		/<li><strong>&lt;u&gt;:<\/strong> &amp; <code>&lt;s&gt; &amp; x<\/code>\.<\/li>/,
	);
});

test("an id in a text is text and is not linked", () => {
	const text = shown("AP-7 is done.");

	assert.doesNotMatch(text, /<a /);
});

test("a line of tabs only is a blank line", () => {
	const text = shown("It works now.", "\t\t", "Done: all of it.");

	assert.match(
		text,
		/<\/p>\n<div class="part"><div class="part-label">Done<\/div>\n<p>all of it\.<\/p>/,
	);
});

test("a text written with Windows line ends has its parts, and no line keeps its line end", () => {
	const text = textInParts(
		"It works now.\r\n\r\nDone:\r\n- One thing.\r\n- Another.\r\n",
	).toString();

	assert.equal(
		text,
		'<p class="first-block">It works now.</p>\n<div class="part"><div class="part-label">Done</div>\n<ul><li>One thing.</li>\n<li>Another.</li>\n</ul>\n</div>\n',
	);
});
