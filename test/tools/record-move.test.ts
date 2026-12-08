import assert from "node:assert/strict";
import { chmodSync, existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, test } from "node:test";
import { type Run, ServiceScene } from "./service-scene.ts";

let scene: ServiceScene;
let from: string;
let to: string;
beforeEach(() => {
	scene = new ServiceScene();
	from = join(scene.folder, "old");
	to = join(scene.folder, "new");
});
afterEach(() => scene.remove());

// Runs one function of the move in tools/portal-service.sh, given its two
// folders.
function runFunction(name: string): Run {
	return scene.runFunction("portal-service.sh", name, [from, to]);
}

function files(folder: string): string[] {
	return existsSync(folder) ? readdirSync(folder).sort() : [];
}

test("the move takes every portal.* file to the new place, and says what it moved", () => {
	scene.write(join(from, "portal.sqlite"), "the record");
	scene.write(join(from, "portal.telegram.json"), "the bot");
	scene.write(join(from, "portal.telegram-sent.json"), "what was sent");

	const run = runFunction("move_record");

	assert.equal(
		run.stdout,
		`OK: moved portal.telegram-sent.json, portal.telegram.json, portal.sqlite from ${from} to ${to}\n`,
	);
	assert.deepEqual(files(to), [
		"portal.sqlite",
		"portal.telegram-sent.json",
		"portal.telegram.json",
	]);
	assert.deepEqual(files(from), []);
});

test("the move leaves the files of other names where they are", () => {
	scene.write(join(from, "portal.sqlite"), "the record");
	scene.write(join(from, "trial.sqlite"), "a trial");

	runFunction("move_record");

	assert.deepEqual(files(from), ["trial.sqlite"]);
});

test("a record to move is one in the old place with none in the new", () => {
	scene.write(join(from, "portal.sqlite"), "the record");

	const run = runFunction("record_needs_moving");

	assert.equal(run.code, 0);
});

test("there is no record to move when the old place holds none", () => {
	scene.write(join(from, "portal.telegram.json"), "the bot");

	const run = runFunction("record_needs_moving");

	assert.equal(run.code, 1);
});

test("there is no record to move when the new place holds one already", () => {
	scene.write(join(to, "portal.sqlite"), "the record");

	const run = runFunction("record_needs_moving");

	assert.equal(run.code, 1);
});

test("two records are refused, both named, and neither is touched", () => {
	scene.write(join(from, "portal.sqlite"), "one");
	scene.write(join(to, "portal.sqlite"), "two");

	const run = runFunction("refuse_record_clash");

	assert.equal(run.code, 1);
	assert.equal(
		run.stderr,
		`FAILED: there are two records, ${from}/portal.sqlite and ${to}/portal.sqlite; keep the one that is right, move the other away, and run this again\n`,
	);
	assert.equal(scene.read(join(from, "portal.sqlite")), "one");
	assert.equal(scene.read(join(to, "portal.sqlite")), "two");
});

test("a file beside the record with a file of the same name at the new place is refused", () => {
	scene.write(join(from, "portal.sqlite"), "the record");
	scene.write(join(from, "portal.telegram.json"), "the bot");
	scene.write(join(to, "portal.telegram.json"), "another bot");

	const run = runFunction("refuse_record_clash");

	assert.equal(
		run.stderr,
		`FAILED: ${from}/portal.telegram.json and ${to}/portal.telegram.json both exist; keep the one that is right, move the other away, and run this again\n`,
	);
});

test("places with no file of the same name are not refused", () => {
	scene.write(join(from, "portal.sqlite"), "the record");
	scene.write(join(to, "portal.telegram.json"), "the bot");

	const run = runFunction("refuse_record_clash");

	assert.equal(run.code, 0);
});

test("a file that cannot be moved ends the move with FAILED, and says which files are where", () => {
	scene.write(join(from, "portal.sqlite"), "the record");
	scene.write(join(from, "portal.telegram.json"), "the bot");
	scene.write(join(to, "kept.txt"), "");
	chmodSync(to, 0o555);

	const run = runFunction("move_record");

	chmodSync(to, 0o755);
	assert.equal(run.code, 1);
	assert.match(
		run.stderr,
		new RegExp(
			`FAILED: portal.telegram.json could not be moved to ${to}; moved there: nothing; still in ${from}: portal.telegram.json, portal.sqlite. The service stays stopped and turned off: run install again to move the rest\n$`,
		),
	);
	assert.equal(scene.read(join(from, "portal.sqlite")), "the record");
});

test("the move run again after a failure moves the rest", () => {
	scene.write(join(from, "portal.sqlite"), "the record");
	scene.write(join(to, "portal.telegram.json"), "moved before");

	const run = runFunction("move_record");

	assert.equal(run.stdout, `OK: moved portal.sqlite from ${from} to ${to}\n`);
	assert.deepEqual(files(to), ["portal.sqlite", "portal.telegram.json"]);
});
