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
		/--bg:#0b0d10; --fg:#f2f5f8; --muted:#b4bfcc;\s+--line:#3d4654; --tint:#161a20; --link:#6cb6ff;/,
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

test("the card of the closing note has a green line at its left", () => {
	const text = page();

	assert.match(text, /\.card\.closing \{ border-left:3px solid #7ee787; \}/);
});

test("two cards stand side by side in columns of 24rem each, and a card alone is at most 46rem wide", () => {
	const text = page();

	assert.match(
		text,
		/\.cards \{ display:grid; grid-template-columns:repeat\(auto-fit,minmax\(24rem,1fr\)\);/,
	);
	assert.match(
		text,
		/\.cards\.alone \{ grid-template-columns:minmax\(0,46rem\); \}/,
	);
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

test("the first line of the Item page's head is muted and small", () => {
	const text = page();

	assert.match(text, /\.crumbs \{ color:var\(--muted\); font-size:\.85rem;/);
});

test("the id in the Item page's title is muted", () => {
	const text = page();

	assert.match(text, /\.item-title \.id \{ color:var\(--muted\);/);
});

test("the first block of a text is a little larger and semi-bold", () => {
	const text = page();

	assert.match(text, /\.first-block \{ font-size:1\.05rem; font-weight:600;/);
});

test("the count beside a heading is muted", () => {
	const text = page();

	assert.match(text, /\.count \{ color:var\(--muted\);/);
});

test("a card is a raised surface with a line around it, and its heading is small, muted and in capitals", () => {
	const text = page();

	assert.match(
		text,
		/\.card \{ background:var\(--tint\); border:1px solid var\(--line\);/,
	);
	assert.match(
		text,
		/\.card h2 \{[^}]*font-size:\.8rem; text-transform:uppercase;[^}]*color:var\(--muted\); \}/,
	);
});

test("a claim's stretch of the bar is filled in green", () => {
	const text = page();

	assert.match(text, /\.timeline \.held \{[^}]*background:#7ee787;/);
});
