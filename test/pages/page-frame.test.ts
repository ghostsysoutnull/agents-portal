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
