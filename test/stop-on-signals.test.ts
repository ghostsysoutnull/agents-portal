import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { type TestContext, test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { isGroupThere } from "./worktrees/stand-ins.ts";

const STOPPING_PORTAL = resolve(import.meta.dirname, "stopping-portal.ts");
const GRACE_MS = 500;
const SECOND_SIGNAL_AFTER_MS = 100;

type StandIn = "sleeper" | "stubborn" | "none";

// The portal of the test, in a process of its own, once it is ready.
async function stoppingPortal(t: TestContext, standIn: StandIn) {
	const folder = mkdtempSync(join(tmpdir(), "stopping-portal-"));
	const child = spawn(
		process.execPath,
		[STOPPING_PORTAL, standIn, String(GRACE_MS), folder],
		{ stdio: ["ignore", "pipe", "inherit"] },
	);
	t.after(() => {
		child.kill("SIGKILL");
		rmSync(folder, { recursive: true, force: true });
	});
	const [ready] = await once(child.stdout, "data");
	assert.equal(String(ready), "ready\n");
	return { child, folder };
}

// The signal that ended the process.
async function endingSignal(child: ReturnType<typeof spawn>) {
	const [, signal] = await once(child, "exit");
	return signal;
}

for (const signal of ["SIGTERM", "SIGINT", "SIGHUP"] as const) {
	test(`on ${signal} the portal stops the script it runs with its whole group, then ends as ${signal} ends it`, async (t) => {
		const { child, folder } = await stoppingPortal(t, "sleeper");

		child.kill(signal);

		assert.equal(await endingSignal(child), signal);
		assert.equal(isGroupThere(folder), false);
	});
}

test("with no script running the portal ends at once", async (t) => {
	const { child } = await stoppingPortal(t, "none");
	const startedAt = performance.now();

	child.kill("SIGTERM");

	assert.equal(await endingSignal(child), "SIGTERM");
	assert.ok(performance.now() - startedAt < GRACE_MS);
});

test("a group that SIGTERM leaves gets SIGKILL after the grace, and a second signal meanwhile changes nothing", async (t) => {
	const { child, folder } = await stoppingPortal(t, "stubborn");
	const startedAt = performance.now();

	child.kill("SIGTERM");
	await sleep(SECOND_SIGNAL_AFTER_MS);
	child.kill("SIGINT");

	assert.equal(await endingSignal(child), "SIGTERM");
	assert.ok(performance.now() - startedAt >= GRACE_MS);
	assert.equal(isGroupThere(folder), false);
});
