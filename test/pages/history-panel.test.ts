import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { historyPanel } from "../../src/pages/history-panel.ts";
import { html } from "../../src/pages/html.ts";

const rows = [{ time: "10:00", who: html`Ann`, what: "created it" }];

describe("historyPanel", () => {
	it("gives the table the class it is given", () => {
		assert.match(
			historyPanel(rows, "narrow").toString(),
			/<table class="narrow">/,
		);
	});

	it("leaves the table without a class when none is given", () => {
		assert.match(historyPanel(rows).toString(), /<table>/);
	});

	it("draws the head row and a row with its time cell", () => {
		const markup = historyPanel(rows).toString();
		assert.match(markup, /<th>Time<\/th><th>Who<\/th><th>What happened<\/th>/);
		assert.match(
			markup,
			/<tr><td class="time">10:00<\/td><td>Ann<\/td><td>created it<\/td><\/tr>/,
		);
	});
});
