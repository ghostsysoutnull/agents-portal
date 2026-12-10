import assert from "node:assert/strict";
import { test } from "node:test";
import { html } from "../../src/pages/html.ts";
import { framedPage } from "../../src/pages/page-frame.ts";

function page(): string {
	return framedPage({ title: "A page", main: html`<p>Text.</p>` }).toString();
}

test("every page has the one dark theme, whatever the system's setting", () => {
	const text = page();

	assert.match(text, /color-scheme: dark;/);
	assert.doesNotMatch(text, /prefers-color-scheme/);
});

test("the theme has the design's colours for the page, its text, muted text, lines, raised surfaces and links", () => {
	const text = page();

	assert.match(
		text,
		/--bg:#0b0d10; --fg:#f2f5f8; --muted:#b4bfcc;\s+--line:#5a6678; --tint:#161a20; --link:#6cb6ff;/,
	);
});

test("each colour of a mark has the design's value", () => {
	const text = page();

	assert.match(
		text,
		/\.grey \{ color:#b4bfcc; \} \.blue \{ color:#6cb6ff; \} \.red \{ color:#ff8a80; \}\s+\.violet \{ color:#c9a5ff; \} \.amber \{ color:#ffc857; \} \.green \{ color:#7ee787; \}/,
	);
});

test("a table's rows light up under the pointer", () => {
	const text = page();

	assert.match(text, /tbody tr:hover \{ background:var\(--tint\); \}/);
});

test("the panel of the closing note has a green line at its left", () => {
	const text = page();

	assert.match(text, /\.panel\.closing \{ border-left:4px solid #7ee787; \}/);
});

test("a note's card is at most 46rem wide", () => {
	const text = page();

	assert.match(text, /\.card\.note \{ max-width:46rem;/);
});

test("a part's label is a small heading in capitals, in the colour of links, and More is muted with a line above it", () => {
	const text = page();

	assert.match(
		text,
		/\.part-label \{[^}]*text-transform:uppercase;[^}]*color:var\(--link\); \}/,
	);
	assert.match(
		text,
		/\.part\.quiet \{ border-top:1px solid var\(--line\);[^}]*color:var\(--muted\); \}/,
	);
});

test("the tables of claims and of History are as wide as what they hold", () => {
	const text = page();

	assert.match(text, /table\.narrow \{ width:auto; \}/);
});

test("the bar of a share is filled in the colour of the run's mark", () => {
	const text = page();

	assert.match(text, /\.share \.bar-filled \{ background:currentColor; \}/);
});

test("the first line of a page's head is muted and small", () => {
	const text = page();

	assert.match(text, /\.crumbs \{ color:var\(--muted\); font-size:\.85rem;/);
});

test("the id in the Item page's title is muted", () => {
	const text = page();

	assert.match(text, /\.subject-title \.id \{ color:var\(--muted\);/);
});

test("the first block of a text is a little larger and semi-bold", () => {
	const text = page();

	assert.match(text, /\.first-block \{ font-size:1\.05rem; font-weight:600;/);
});

test("the count beside a heading is muted", () => {
	const text = page();

	assert.match(text, /\.count \{ color:var\(--muted\);/);
});

test("a card is a raised surface with a line around it", () => {
	const text = page();

	assert.match(
		text,
		/\.card \{ background:var\(--tint\); border:1px solid var\(--line\);/,
	);
});

test("a claim's stretch of the bar is filled in green", () => {
	const text = page();

	assert.match(text, /\.timeline \.held \{[^}]*background:#7ee787;/);
});

test("a page of 72rem stays centred, and its row of links reaches out to where the row of a wide page stands", () => {
	const text = page();

	assert.match(
		text,
		/main, \.notice \{ max-width:72rem; margin:0 auto; \}\nmain\.wide \{ max-width:86rem; \}/,
	);
	assert.match(text, /html \{ scrollbar-gutter:stable; \}/);
	assert.match(text, /body \{ container-type:inline-size; \}/);
	assert.match(
		text,
		/main:not\(\.wide\) \{ --frame-out:clamp\(0px, \(100cqw - 72rem\) \/ 2, 7rem\); \}/,
	);
	assert.match(
		text,
		/main:not\(\.wide\) \.page-head nav\.pages \{ flex-basis:calc\(100% \+ 2 \* var\(--frame-out\)\); margin:0 calc\(-1 \* var\(--frame-out\)\); \}/,
	);
});
