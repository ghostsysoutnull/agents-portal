import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { PortalRecord } from "../../src/api/portal-record.ts";
import { assembleApp, assembleRecord } from "../../src/main.ts";
import { EpicStandings } from "../../src/record/epic-standings.ts";
import { SliceStandings } from "../../src/record/slice-standings.ts";
import { noon } from "./portal.ts";

const ORIGIN = "http://127.0.0.1:4270";
const aThing = { project: "AP", title: "A thing", description: "" };
const api = { kind: "api" } as const;

// Count how often the address asks the standing of one slice or one epic,
// which is once for each group when a list reads group by group.
class Reads {
	count = 0;
}

class CountingSliceStandings extends SliceStandings {
	readonly #reads: Reads;

	constructor(record: PortalRecord, reads: Reads) {
		super(record.slices, record.workItems);
		this.#reads = reads;
	}

	override getOf(named: Parameters<SliceStandings["getOf"]>[0]) {
		this.#reads.count++;
		return super.getOf(named);
	}
}

class CountingEpicStandings extends EpicStandings {
	readonly #reads: Reads;

	constructor(record: PortalRecord, reads: Reads) {
		super(record.epics, record.workItems);
		this.#reads = reads;
	}

	override getOf(named: Parameters<EpicStandings["getOf"]>[0]) {
		this.#reads.count++;
		return super.getOf(named);
	}
}

function appOver(record: PortalRecord) {
	return assembleApp({
		record,
		allowedHosts: ["127.0.0.1:4270"],
		clock: { now: () => noon },
		timeZone: "UTC",
		output: { print: () => {} },
	});
}

function recordWithTwoSlicesAndEpics() {
	const record = assembleRecord(new DatabaseSync(":memory:"), {
		now: () => noon,
	});
	record.projects.create({ key: "AP", name: "Agents Portal" }, api);
	for (const _each of [1, 2]) {
		record.slices.create(aThing, api);
		record.epics.create(aThing, api);
	}
	return record;
}

const LISTS = ["/projects/AP", "/projects/AP/slices", "/projects/AP/epics"];

for (const address of LISTS) {
	test(`${address} asks for the standing of no slice and no epic one by one`, async () => {
		const record = recordWithTwoSlicesAndEpics();
		const reads = new Reads();
		const app = appOver({
			...record,
			sliceStandings: new CountingSliceStandings(record, reads),
			epicStandings: new CountingEpicStandings(record, reads),
		});

		const response = await app.request(`${ORIGIN}/api${address}`);

		assert.equal(response.status, 200);
		assert.equal(reads.count, 0);
	});
}
