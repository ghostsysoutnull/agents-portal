import assert from "node:assert/strict";
import { test } from "node:test";
import { findTappedButton } from "../../src/telegram/button-data.ts";

// What a tap's data names: an option passed, a letter, or the choices of the
// rows, each with a mark of its own.

const READ_DATA = [
	["q:AP:4:1", { project: "AP", question: 4, mark: "q", place: 1 }],
	["o:AP:4:B", { project: "AP", question: 4, mark: "o", letter: "B" }],
	["c:AP:4:ABA", { project: "AP", question: 4, mark: "c", choices: "ABA" }],
	["s:AP:4:A-", { project: "AP", question: 4, mark: "s", choices: "A-" }],
	[
		"c:ABCDEFGHIJ:999999999:ABCDEFGH",
		{
			project: "ABCDEFGHIJ",
			question: 999_999_999,
			mark: "c",
			choices: "ABCDEFGH",
		},
	],
] as const;

for (const [data, tapped] of READ_DATA) {
	test(`the data ${data} is read`, () => {
		assert.deepEqual(findTappedButton(data), tapped);
	});
}

const NOT_READ = [
	"o:AP:4:b",
	"o:AP:4:AB",
	"c:AP:4:A",
	"c:AP:4:ABCDEFGHI",
	"s:AP:04:AB",
	"s:ap:4:AB",
	"x:AP:4:AB",
	"c:AP:4:AB:1",
	"o:AP:0:A",
	"s:AP:4:",
	"",
];

for (const data of NOT_READ) {
	test(`the data ${JSON.stringify(data)} names no button`, () => {
		assert.equal(findTappedButton(data), undefined);
	});
}

test("no data names no button", () => {
	assert.equal(findTappedButton(undefined), undefined);
});
