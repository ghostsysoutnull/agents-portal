import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { PortalRecord } from "../../src/api/portal-record.ts";
import { assembleRecord } from "../../src/main.ts";
import type { Actor } from "../../src/record/event.ts";
import { UnknownProjectError } from "../../src/record/unknown-project-error.ts";

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const api: Actor = { kind: "api" };

type Setup = {
	readonly record: PortalRecord;
	// Moves the record's clock to so many minutes after noon.
	readonly setMinutes: (minutes: number) => void;
};

// The projects AP and XY, at noon.
function recordWithProjects(): Setup {
	let now = noon;
	const record = assembleRecord(new DatabaseSync(":memory:"), {
		now: () => now,
	});
	record.projects.create({ key: "AP", name: "Agents Portal" }, api);
	record.projects.create({ key: "XY", name: "Another project" }, api);
	return {
		record,
		setMinutes: (minutes) => {
			now = noon.add({ minutes });
		},
	};
}

function minutesAfterNoon(minutes: number): string {
	return noon.add({ minutes }).toString();
}

test("a project that was never turned has no onSince", () => {
	const { record } = recordWithProjects();

	assert.equal(record.telegramSwitch.onSince("AP"), undefined);
});

test("a project that is on has the time of the turn as onSince", () => {
	const { record, setMinutes } = recordWithProjects();

	setMinutes(5);
	record.telegramSwitch.turn({ project: "AP", on: true }, api);
	setMinutes(9);

	assert.equal(
		record.telegramSwitch.onSince("AP")?.toString(),
		minutesAfterNoon(5),
	);
});

test("a project turned off after on has no onSince", () => {
	const { record, setMinutes } = recordWithProjects();

	setMinutes(5);
	record.telegramSwitch.turn({ project: "AP", on: true }, api);
	setMinutes(6);
	record.telegramSwitch.turn({ project: "AP", on: false }, api);

	assert.equal(record.telegramSwitch.onSince("AP"), undefined);
});

test("on, off and on again has the time of the second turn on", () => {
	const { record, setMinutes } = recordWithProjects();

	setMinutes(5);
	record.telegramSwitch.turn({ project: "AP", on: true }, api);
	setMinutes(6);
	record.telegramSwitch.turn({ project: "AP", on: false }, api);
	setMinutes(7);
	record.telegramSwitch.turn({ project: "AP", on: true }, api);

	assert.equal(
		record.telegramSwitch.onSince("AP")?.toString(),
		minutesAfterNoon(7),
	);
});

test("turning on a project that is on leaves its onSince at the first turn", () => {
	const { record, setMinutes } = recordWithProjects();

	setMinutes(5);
	record.telegramSwitch.turn({ project: "AP", on: true }, api);
	setMinutes(8);
	record.telegramSwitch.turn({ project: "AP", on: true }, api);

	assert.equal(
		record.telegramSwitch.onSince("AP")?.toString(),
		minutesAfterNoon(5),
	);
});

test("a turn in one project gives the other no onSince", () => {
	const { record, setMinutes } = recordWithProjects();

	setMinutes(5);
	record.telegramSwitch.turn({ project: "AP", on: true }, api);

	assert.equal(record.telegramSwitch.onSince("XY"), undefined);

	setMinutes(6);
	record.telegramSwitch.turn({ project: "XY", on: true }, api);

	assert.equal(
		record.telegramSwitch.onSince("AP")?.toString(),
		minutesAfterNoon(5),
	);
	assert.equal(
		record.telegramSwitch.onSince("XY")?.toString(),
		minutesAfterNoon(6),
	);
});

test("onSince of a project that is not known is refused", () => {
	const { record } = recordWithProjects();

	assert.throws(() => record.telegramSwitch.onSince("NO"), UnknownProjectError);
});
