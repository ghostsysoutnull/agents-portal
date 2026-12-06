import assert from "node:assert/strict";
import { test } from "node:test";
import { PILLED_ROWS } from "../../src/pages/work-item-pills.ts";

test("an archived work item's pill is grey as open's is, with no symbol", () => {
	const cell = PILLED_ROWS.statusCell("archived").toString();

	assert.equal(
		cell,
		'<td class="status-cell"><span class="status-pill s-open">archived</span></td>',
	);
});

test("an archived work item's row has the strip of open's colour", () => {
	assert.equal(
		PILLED_ROWS.rowTag("archived").toString(),
		'<tr class="row-open">',
	);
});
