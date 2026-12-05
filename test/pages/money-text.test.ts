import assert from "node:assert/strict";
import { test } from "node:test";
import { moneyText } from "../../src/pages/money-text.ts";

test("money is dollars with two decimals", () => {
	assert.equal(moneyText(3.5205034), "$3.52");
});

test("less than a cent that is not zero reads under a cent", () => {
	assert.equal(moneyText(0.0002441), "under $0.01");
});

test("no money reads as zero dollars", () => {
	assert.equal(moneyText(0), "$0.00");
});
