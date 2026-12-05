import assert from "node:assert/strict";
import { test } from "node:test";
import { html } from "../../src/pages/html.ts";

test("a value put into markup is escaped", () => {
	const title = `<b class="x">Tom's & Jerry's</b>`;

	const markup = html`<td>${title}</td>`;

	assert.equal(
		markup.toString(),
		"<td>&lt;b class=&quot;x&quot;&gt;Tom&#39;s &amp; Jerry&#39;s&lt;/b&gt;</td>",
	);
});

test("markup put into markup is kept as it is", () => {
	const cell = html`<td>${"a < b"}</td>`;

	const row = html`<tr>${cell}</tr>`;

	assert.equal(row.toString(), "<tr><td>a &lt; b</td></tr>");
});

test("a list put into markup is put in item by item, each escaped", () => {
	const markup = html`<p>${["<", html`<br>`, 3]}</p>`;

	assert.equal(markup.toString(), "<p>&lt;<br>3</p>");
});
