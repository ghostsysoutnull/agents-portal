import assert from "node:assert/strict";
import { test } from "node:test";
import { HelpInline } from "../../src/pages/help-inline.ts";
import { HelpText } from "../../src/pages/help-text.ts";

const INLINE = new HelpInline(new Set(["setting-up", "pages"]));

function render(doc: string): string {
	return new HelpText(doc, INLINE).render().toString();
}

function renderWords(words: string): string {
	return new HelpText(`# T\n\n${words}\n`, INLINE).render().toString();
}

test("the first line, a # and the title, is left out", () => {
	const page = render("# The title\n\nThe lead.\n");

	assert.ok(!page.includes("The title"));
});

test("a first line that is no title is kept as text", () => {
	const page = render("The lead.\n");

	assert.ok(page.includes('<p class="lead">The lead.</p>'));
});

test("the first block, when it is a paragraph, is the lead, with its lines joined by a space", () => {
	const page = render("# T\n\nOne line\nanother line.\n\n## Panel\n\nText.\n");

	assert.ok(page.includes('<p class="lead">One line another line.</p>'));
	assert.ok(page.includes("<p>Text.</p>"));
});

test("a first block that is a table is no lead, and stands above the panels", () => {
	const page = render("# T\n\n| A |\n| - |\n| b |\n\n## Panel\n\nText.\n");

	assert.ok(!page.includes('class="lead"'));
	assert.ok(page.indexOf("<table>") < page.indexOf('<section class="panel">'));
});

test("a block after the lead and before the first heading stands above the panels, as the block it is", () => {
	const page = render("# T\n\nLead.\n\n- one\n- two\n\n## Panel\n\nText.\n");

	assert.ok(page.indexOf("<ul>") < page.indexOf('<section class="panel">'));
	assert.ok(page.includes("<li>one</li><li>two</li>"));
});

test("a heading line is a block of its own, with a panel for the blocks up to the next heading", () => {
	const page = render(
		"# T\n\nLead.\n\nstuff\n## First\n\nA.\n\nB.\n## Second\nC.\n",
	);

	assert.match(
		page,
		/<h2>First<\/h2><div class="panel-body">\n<p>A\.<\/p>\n?<p>B\.<\/p>/,
	);
	assert.match(page, /<h2>Second<\/h2><div class="panel-body">\n<p>C\.<\/p>/);
	assert.ok(page.indexOf("<p>stuff</p>") < page.indexOf("<h2>First</h2>"));
});

test("a panel's heading is read for code", () => {
	const page = render("# T\n\nLead.\n\n## What `/lead` gives\n\nText.\n");

	assert.ok(page.includes("<h2>What <code>/lead</code> gives</h2>"));
});

test("a block of code keeps its lines as they are, blank ones and ## ones too, and nothing in it is read", () => {
	const doc =
		"# T\n\nLead.\n\n## P\n\n```\nfirst `x`\n\n## not a heading\n[asked] [a](setting-up.md) <b>\n```\n\nAfter.\n";

	const page = render(doc);

	assert.ok(
		page.includes(
			"<pre><code>first `x`\n\n## not a heading\n[asked] [a](setting-up.md) &lt;b&gt;</code></pre>",
		),
	);
	assert.ok(page.includes("<p>After.</p>"));
	assert.equal(page.match(/<section/g)?.length, 1);
});

test("a block of code that is not closed runs to the end of the doc", () => {
	const page = render("# T\n\nLead.\n\n```\nline\n");

	assert.ok(page.includes("<pre><code>line\n</code></pre>"));
});

test("a table has headings, leaves out its second line and has a row for each other line", () => {
	const page = render(
		"# T\n\nLead.\n\n| A | B |\n| --- | --- |\n| 1 | 2 |\n| 3 | 4 |\n",
	);

	assert.ok(page.includes("<thead><tr><th>A</th><th>B</th></tr></thead>"));
	assert.ok(page.includes("<tr><td>1</td><td>2</td></tr>"));
	assert.ok(page.includes("<tr><td>3</td><td>4</td></tr>"));
	assert.ok(!page.includes("---"));
});

test("a cell with nothing in it is an empty cell, and a table of three columns has its class", () => {
	const page = render(
		"# T\n\nLead.\n\n| A | B | C |\n| - | - | - |\n| 1 | [refused] | |\n",
	);

	assert.ok(page.includes('<table class="three">'));
	assert.ok(
		page.includes(
			'<tr><td>1</td><td><span class="mark refused">refused</span></td><td></td></tr>',
		),
	);
});

test("a table of two columns has no class, and one of headings alone has no row", () => {
	const page = render("# T\n\nLead.\n\n| A | B |\n| - | - |\n");

	assert.ok(page.includes("<table>"));
	assert.ok(page.includes("<tbody>\n\n</tbody>"));
});

test("a cell is read for code, links and marks", () => {
	const page = render(
		"# T\n\nLead.\n\n| A |\n| - |\n| `x` [asked] [p](pages.md) |\n",
	);

	assert.ok(
		page.includes(
			'<td><code>x</code> <span class="mark asked">asked</span> <a href="/help/pages">p</a></td>',
		),
	);
});

test("an entry of a list goes on with the lines that start with two spaces, joined by a space", () => {
	const page = render("# T\n\nLead.\n\n- one\n  and more\n- two\n");

	assert.ok(page.includes("<ul><li>one and more</li><li>two</li></ul>"));
});

test("an entry of a list is read for code and links", () => {
	const page = render("# T\n\nLead.\n\n- `a` and [b](https://example.com/x)\n");

	assert.ok(
		page.includes(
			'<li><code>a</code> and <a href="https://example.com/x">b</a></li>',
		),
	);
});

test("a paragraph that starts with a dash and no space is a paragraph", () => {
	const page = render("# T\n\nLead.\n\n-one\n");

	assert.ok(page.includes("<p>-one</p>"));
});

test("a doc that ends in a line break and one that does not give the same page", () => {
	assert.equal(
		render("# T\n\nLead.\n\n## P\n\nText."),
		render("# T\n\nLead.\n\n## P\n\nText.\n"),
	);
});

test("a doc with Windows line breaks gives the same page", () => {
	const unix = "# T\n\nLead.\n\n## P\n\n- a\n  b\n";

	assert.equal(render(unix.replaceAll("\n", "\r\n")), render(unix));
});

test("a doc of whitespace alone, and an empty one, give no block", () => {
	assert.equal(render("").trim(), "");
	assert.equal(render("   \n\n \n").trim(), "");
});

test("a doc of its title alone gives no block", () => {
	assert.equal(render("# T\n").trim(), "");
});

test("a link to the file of a help page of the list leads to that page", () => {
	assert.ok(
		renderWords("[setup](setting-up.md)").includes(
			'<a href="/help/setting-up">setup</a>',
		),
	);
});

test("a link to a file that is no help page of the list, or that has a path, is its words alone", () => {
	for (const address of [
		"telegram.md",
		"../setup/setup-guide.md",
		"docs/help/pages.md",
		"setting-up",
		"/api",
		"javascript:alert",
		"HTTPS://x.org",
		"ftp://x.org",
	]) {
		const page = renderWords(`[words](${address})`);

		assert.ok(page.includes('<p class="lead">words</p>'), address);
		assert.ok(!page.includes("<a "), address);
	}
});

test("a link to a web address, with https or http, leads there", () => {
	assert.ok(
		renderWords("[a](https://x.org/y?z=1&w=2)").includes(
			'<a href="https://x.org/y?z=1&amp;w=2">a</a>',
		),
	);
	assert.ok(
		renderWords("[a](http://x.org)").includes('<a href="http://x.org">a</a>'),
	);
});

test("the words of a link are shown as text", () => {
	assert.ok(
		renderWords("[a <b> & c](https://x.org)").includes(
			'<a href="https://x.org">a &lt;b&gt; &amp; c</a>',
		),
	);
});

test("asked and refused are marks, and any other word in brackets stays as written", () => {
	const page = renderWords("[asked] [refused] [other] [Asked] []");

	assert.ok(
		page.includes(
			'<span class="mark asked">asked</span> <span class="mark refused">refused</span> [other] [Asked] []',
		),
	);
});

test("nothing inside code is read as a link or a mark", () => {
	const page = renderWords("`[asked] [a](pages.md) <i>`");

	assert.ok(page.includes("<code>[asked] [a](pages.md) &lt;i&gt;</code>"));
});

test("a backtick with no pair, and a pair with nothing between, are text", () => {
	assert.ok(renderWords("a ` b").includes("a ` b"));
	assert.ok(renderWords("a `` b").includes("a `` b"));
});

test("every character that is not read is shown as text, so no HTML of the doc reaches the page", () => {
	const page = renderWords("<script>alert(\"x\")</script> & 'q'");

	assert.ok(!page.includes("<script>"));
	assert.ok(
		page.includes(
			"&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;q&#39;",
		),
	);
});

test("a < or an & in a table, a list and a heading is shown as it is", () => {
	const page = render(
		"# T\n\nLead.\n\n## a < b\n\n| A |\n| - |\n| & |\n\n- <i>\n",
	);

	assert.ok(page.includes("<h2>a &lt; b</h2>"));
	assert.ok(page.includes("<td>&amp;</td>"));
	assert.ok(page.includes("<li>&lt;i&gt;</li>"));
});

test("a paragraph right after a table, in the same panel, is a remark on it, and any other paragraph stays plain", () => {
	const page = render(
		"# T\n\nLead.\n\n## P\n\nBefore.\n\n| A |\n| - |\n| 1 |\n\nRemark.\n\nAfter the remark.\n\n## Q\n\nFirst of Q.\n",
	);

	assert.ok(page.includes("<p>Before.</p>"));
	assert.ok(page.includes('<p class="muted small">Remark.</p>'));
	assert.ok(page.includes("<p>After the remark.</p>"));
	assert.ok(page.includes("<p>First of Q.</p>"));
});

test("a paragraph that opens the next panel after a panel that ends in a table is plain", () => {
	const page = render(
		"# T\n\nLead.\n\n## P\n\n| A |\n| - |\n| 1 |\n\n## Q\n\nOpening.\n",
	);

	assert.ok(page.includes("<p>Opening.</p>"));
});

test("code is found first: in [a `b](c)` d the code is no part of a link", () => {
	const page = renderWords("[a `b](c)` d");

	assert.ok(page.includes("[a <code>b](c)</code> d"));
	assert.ok(!page.includes("<a "));
});
