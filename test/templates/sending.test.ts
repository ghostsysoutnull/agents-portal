import assert from "node:assert/strict";
import {
	existsSync,
	readdirSync,
	readFileSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { describe, type TestContext, test } from "node:test";
import { Repositories } from "./repositories.ts";
import {
	commitOf,
	install,
	installedScene,
	lastErrorFile,
	untilLastError,
} from "./scene.ts";
import { freePort } from "./served-portal.ts";
import {
	type Answering,
	answerTo,
	type Call,
	type Reply,
	StandInPortal,
} from "./stand-in-portal.ts";

const NOTED_STATE = /^\d{20}-\d+\.json$/;

function statesFolder(clone: string): string {
	return join(clone, ".git", "agents-portal-states");
}

function notedStates(clone: string): string[] {
	return readdirSync(statesFolder(clone)).filter((name) =>
		NOTED_STATE.test(name),
	);
}

function lastError(clone: string): string | undefined {
	const file = lastErrorFile(clone);
	return existsSync(file) ? readFileSync(file, "utf8") : undefined;
}

// A noted state as the hook writes it, at the place in the order a test
// gives: 1 before 2, and both before any the hook notes.
function writeNotedState(
	clone: string,
	place: number,
	branches: object[],
): void {
	const name = `${String(place).padStart(20, "0")}-1.json`;
	writeFileSync(join(statesFolder(clone), name), JSON.stringify({ branches }));
}

test("the portal down: git's command and send write nothing, no noted state is left, and last-error says so", async (t) => {
	const { portal, repositories, clone } = await installedScene(t);
	await portal.stop();

	const run = await repositories.run(clone, [
		"git",
		"commit",
		"-q",
		"--allow-empty",
		"-m",
		"AP-1: while down",
	]);
	const sent = await repositories.send(clone);

	assert.deepEqual(run, { code: 0, stdout: "", stderr: "" });
	assert.deepEqual(sent, { code: 0, stdout: "", stderr: "" });
	assert.deepEqual(notedStates(clone), []);
	assert.match(
		lastError(clone) ?? "",
		/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ The portal at .* did not answer: .*\n$/,
	);
});

test("the portal up again: the next commit brings both commits, and last-error is gone", async (t) => {
	const { portal, repositories, clone } = await installedScene(t);
	await portal.stop();
	const whileDown = await repositories.commit(clone, "AP-1: while down");
	await repositories.send(clone);

	await portal.listen();
	const whileUp = await repositories.commit(clone, "AP-1: while up");
	await repositories.send(clone);

	assert.ok(await commitOf(portal, whileDown));
	assert.ok(await commitOf(portal, whileUp));
	assert.equal(lastError(clone), undefined);
});

test("with Python missing, git's command succeeds and writes nothing more", async (t) => {
	const { repositories, clone } = await installedScene(t);
	const gitOnly = repositories.folderOf("git-only");
	const realGit = (
		await repositories.run(clone, ["sh", "-c", "command -v git"])
	).stdout.trim();
	symlinkSync(realGit, join(gitOnly, "git"));

	const run = await repositories.run(
		clone,
		["git", "commit", "-q", "--allow-empty", "-m", "AP-1: no Python"],
		{ PATH: gitOnly },
	);

	assert.deepEqual(run, { code: 0, stdout: "", stderr: "" });
});

test("with the copy of the script gone, git's command succeeds and writes nothing more", async (t) => {
	const { repositories, clone } = await installedScene(t);
	rmSync(join(clone, ".git", "hooks", "agents-portal-repository.py"));

	const run = await repositories.run(clone, [
		"git",
		"commit",
		"-q",
		"--allow-empty",
		"-m",
		"AP-1: no copy",
	]);

	assert.deepEqual(run, { code: 0, stdout: "", stderr: "" });
});

test("a noted state whose tip the clone lacks is removed, and the same send goes on with the next", async (t) => {
	const { portal, repositories, clone } = await installedScene(t);
	const tip = await repositories.commit(clone, "AP-1: a change");
	await repositories.send(clone);
	writeNotedState(clone, 1, [{ name: "main", tip: "d".repeat(40) }]);
	writeNotedState(clone, 2, [
		{ name: "main", tip },
		{ name: "extra", tip },
	]);

	await repositories.send(clone);

	assert.deepEqual(notedStates(clone), []);
	const { branches } = await portal.get("/projects/AP/repository");
	assert.deepEqual(
		branches.map((branch: { name: string }) => branch.name),
		["extra", "main"],
	);
});

test("a noted state that fails leaves its line in last-error", async (t) => {
	const { repositories, clone } = await installedScene(t);
	writeNotedState(clone, 1, [{ name: "main", tip: "d".repeat(40) }]);

	await repositories.send(clone);

	assert.match(
		lastError(clone) ?? "",
		/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ A noted state could not be sent: .*\n$/,
	);
});

test("a proxy set in the environment is not used", async (t) => {
	const { portal, repositories, clone } = await installedScene(t);
	const proxy = `http://127.0.0.1:${await freePort()}`;
	const proxies = { HTTP_PROXY: proxy, http_proxy: proxy, ALL_PROXY: proxy };

	await repositories.run(
		clone,
		["git", "commit", "-q", "--allow-empty", "-m", "AP-1: a change"],
		proxies,
	);
	await repositories.send(clone, proxies);

	assert.equal((await portal.commits()).length, 1);
});

// How the stand-in of a scene answers beyond the sending of a state: after a
// delay, and to the reading of the tips as the test says, when not with the
// commit it holds.
type StandInOptions = {
	readonly replyDelayMs?: number;
	readonly answerReadingOfTips?: () => Reply;
};

// A clone with one commit, installed against a stand-in that holds that
// commit as main's tip and answers states as the test says.
async function standInScene(
	t: TestContext,
	answerState: Answering,
	{ replyDelayMs = 0, answerReadingOfTips }: StandInOptions = {},
) {
	const repositories = new Repositories();
	await repositories.remote();
	let heldTip = "";
	const holdingTip = (): Reply => ({
		status: 200,
		body: { branches: [{ name: "main", tip: heldTip }], notPushed: [] },
	});
	const standIn = await StandInPortal.start((call) => {
		if (heldTip === "") {
			return { status: 200, body: answerTo(call) };
		}
		if (call.method === "GET") {
			return (answerReadingOfTips ?? holdingTip)();
		}
		return answerState(call);
	}, replyDelayMs);
	t.after(async () => {
		await standIn.stop();
		repositories.remove();
	});
	const clone = await repositories.clone("work", standIn.mcpUrl());
	const first = await repositories.commit(clone, "AP-1: held by the portal");
	await install(repositories, clone);
	heldTip = first;
	const statesBefore = standIn.statesPosted().length;
	// The commits of each state sent since the scene was set.
	const commitsSent = () =>
		standIn
			.statesPosted()
			.slice(statesBefore)
			.map((call) =>
				call.body.commits.map((commit: { id: string }) => commit.id),
			);
	return { repositories, clone, standIn, first, commitsSent };
}

// The first line of the message of the last commit a state brings.
function lastMessageOf(call: Call): string {
	return call.body.commits.at(-1).message.split("\n")[0];
}

for (const refused of [409, 400]) {
	test(`answered ${refused}, the noted state is removed and the next is still sent`, async (t) => {
		const { repositories, clone, first, commitsSent } = await standInScene(
			t,
			(call) =>
				lastMessageOf(call) === "AP-1: refused"
					? { status: refused, body: { refusal: "Refused by the stand-in." } }
					: { status: 200, body: answerTo(call) },
		);
		const second = await repositories.commit(clone, "AP-1: refused");
		const third = await repositories.commit(clone, "AP-1: taken");

		await repositories.send(clone);

		const sentAgain = refused === 409 ? [[first, second]] : [];
		assert.deepEqual(commitsSent(), [[second], ...sentAgain, [second, third]]);
		assert.deepEqual(notedStates(clone), []);
	});
}

test("a call that outlasts the limit counts as not answered: every noted state is removed", async (t) => {
	const { repositories, clone, standIn } = await standInScene(t, () => "never");
	const tip = await repositories.git(clone, "rev-parse", "HEAD");
	writeNotedState(clone, 1, [{ name: "main", tip }]);
	writeNotedState(clone, 2, [{ name: "main", tip }]);
	const postedBefore = standIn.statesPosted().length;
	const started = performance.now();

	await repositories.send(clone, { PORTAL_SCRIPT_TIMEOUT: "1" });

	assert.ok(performance.now() - started < 5000);
	assert.equal(standIn.statesPosted().length, postedBefore + 1);
	assert.deepEqual(notedStates(clone), []);
	assert.match(lastError(clone) ?? "", /did not answer/);
});

test("a call that trickles past the limit in all counts as not answered", {
	timeout: 15_000,
}, async (t) => {
	const { repositories, clone } = await standInScene(t, () => "trickle");
	const tip = await repositories.git(clone, "rev-parse", "HEAD");
	writeNotedState(clone, 1, [{ name: "main", tip }]);
	const started = performance.now();

	await repositories.send(clone, { PORTAL_SCRIPT_TIMEOUT: "2" });

	assert.ok(performance.now() - started < 4000);
	assert.deepEqual(notedStates(clone), []);
	assert.match(lastError(clone) ?? "", /did not answer within 2 seconds/);
});

test("two send at once: each state reaches the portal once", async (t) => {
	const { repositories, clone, commitsSent } = await standInScene(
		t,
		(call) => ({ status: 200, body: answerTo(call) }),
		{ replyDelayMs: 100 },
	);
	const commits = [
		await repositories.commit(clone, "AP-1: one"),
		await repositories.commit(clone, "AP-1: two"),
		await repositories.commit(clone, "AP-1: three"),
	];

	await Promise.all([repositories.send(clone), repositories.send(clone)]);

	assert.deepEqual(
		commitsSent().map((sent) => sent.at(-1)),
		commits,
	);
});

// Trying again (AP-90).

const QUICK_WAITS = { PORTAL_SCRIPT_WAITS: "0.05,0.05,0.05" };
// Leaves the test 3 seconds to start the portal again between two tries.
const WAITS_TO_RESTART = { PORTAL_SCRIPT_WAITS: "3" };
const DESIGNS_FIRST_WAIT_MS = 2000;

// The state main's tip has, noted before any the hook notes, at the place
// in the order a test gives.
async function noteMainsTip(
	repositories: Repositories,
	clone: string,
	place = 1,
) {
	const tip = await repositories.git(clone, "rev-parse", "HEAD");
	writeNotedState(clone, place, [{ name: "main", tip }]);
}

// Breaks the connection of the first sending, and takes every later one.
function breakingTheFirstSending(): Answering {
	let sendings = 0;
	return (call) => {
		sendings += 1;
		return sendings === 1 ? "break" : { status: 200, body: answerTo(call) };
	};
}

// Each of these waits for a while, and each has its own clone and portal, so
// they run at once to keep the whole run short.
describe("trying again", { concurrency: true }, () => {
	test("the portal down at the first try and up at a later one: the state is sent, and last-error is gone", async (t) => {
		const { portal, repositories, clone } = await installedScene(t);
		await portal.stop();
		const commit = await repositories.commit(
			clone,
			"AP-1: while restarting",
			WAITS_TO_RESTART,
		);

		await untilLastError(clone);
		await portal.listen();
		await repositories.send(clone);

		assert.ok(await commitOf(portal, commit));
		assert.deepEqual(notedStates(clone), []);
		assert.equal(lastError(clone), undefined);
	});

	test("a commit and a push noted while the portal is down are recorded as when it was up, once it is up at a later try", async (t) => {
		const { portal, repositories, clone } = await installedScene(t);
		await portal.stop();
		const commit = await repositories.commit(
			clone,
			"AP-1: a change",
			WAITS_TO_RESTART,
		);
		await repositories.gitWith(
			WAITS_TO_RESTART,
			clone,
			"push",
			"-q",
			"origin",
			"main",
		);

		await untilLastError(clone);
		await portal.listen();
		await repositories.send(clone);

		const [recorded] = await portal.events("commit-recorded");
		assert.equal(recorded.details.arrivedPushed, undefined);
		const pushes = await portal.events("push-recorded");
		assert.deepEqual(
			pushes.map((push) => push.details.commits),
			[[commit]],
		);
	});

	test("a stand-in that breaks every connection is called once for each try, then every noted state is removed", async (t) => {
		const { repositories, clone, standIn } = await standInScene(
			t,
			() => "break",
			{ answerReadingOfTips: () => "break" },
		);
		await noteMainsTip(repositories, clone);
		const callsBefore = standIn.calls.length;

		await repositories.send(clone, QUICK_WAITS);

		assert.equal(standIn.calls.length - callsBefore, 4);
		assert.deepEqual(notedStates(clone), []);
		assert.match(lastError(clone) ?? "", /did not answer/);
	});

	test("an answered reading of the tips does not start the count anew: four sendings that break, then send ends", async (t) => {
		const { repositories, clone, standIn } = await standInScene(
			t,
			() => "break",
		);
		await noteMainsTip(repositories, clone);
		const sendingsBefore = standIn.statesPosted().length;

		await repositories.send(clone, QUICK_WAITS);

		assert.equal(standIn.statesPosted().length - sendingsBefore, 4);
		assert.deepEqual(notedStates(clone), []);
	});

	test("a 409, then a broken connection at the second sending, is tried again within the same count", async (t) => {
		let sendings = 0;
		const { repositories, clone, standIn } = await standInScene(t, () => {
			sendings += 1;
			return sendings % 2 === 1
				? { status: 409, body: { refusal: "A commit is missing." } }
				: "break";
		});
		await noteMainsTip(repositories, clone);
		const sendingsBefore = standIn.statesPosted().length;

		await repositories.send(clone, { PORTAL_SCRIPT_WAITS: "0.05" });

		assert.equal(standIn.statesPosted().length - sendingsBefore, 4);
		assert.deepEqual(notedStates(clone), []);
		assert.match(lastError(clone) ?? "", /did not answer/);
	});

	test("a 500 whose connection breaks after the first part of its text is tried again", async (t) => {
		const { repositories, clone, standIn } = await standInScene(
			t,
			() => "break-midway",
		);
		await noteMainsTip(repositories, clone);
		const sendingsBefore = standIn.statesPosted().length;

		await repositories.send(clone, QUICK_WAITS);

		assert.equal(standIn.statesPosted().length - sendingsBefore, 4);
		assert.deepEqual(notedStates(clone), []);
		assert.match(lastError(clone) ?? "", /did not answer: /);
	});

	test("the next state starts with its own first try", async (t) => {
		let sendings = 0;
		const { repositories, clone, standIn } = await standInScene(t, (call) => {
			sendings += 1;
			return sendings === 2 ? { status: 200, body: answerTo(call) } : "break";
		});
		await noteMainsTip(repositories, clone, 1);
		await noteMainsTip(repositories, clone, 2);
		const sendingsBefore = standIn.statesPosted().length;

		await repositories.send(clone, QUICK_WAITS);

		const firstStatesSendings = 2;
		const secondStatesSendings = 4;
		assert.equal(
			standIn.statesPosted().length - sendingsBefore,
			firstStatesSendings + secondStatesSendings,
		);
	});

	test("a call that takes longer than the limit is made once, whatever the waits", async (t) => {
		const { repositories, clone, standIn } = await standInScene(
			t,
			() => "never",
		);
		await noteMainsTip(repositories, clone);
		const sendingsBefore = standIn.statesPosted().length;

		await repositories.send(clone, {
			...QUICK_WAITS,
			PORTAL_SCRIPT_TIMEOUT: "0.5",
		});

		assert.equal(standIn.statesPosted().length - sendingsBefore, 1);
		assert.deepEqual(notedStates(clone), []);
	});

	test("a state noted while send waits to try again is sent after the one that waits", async (t) => {
		const firstSendingCame = Promise.withResolvers<void>();
		const firstSendingLetGo = Promise.withResolvers<void>();
		let sendings = 0;
		const { repositories, clone, commitsSent } = await standInScene(
			t,
			async (call) => {
				sendings += 1;
				if (sendings > 1) {
					return { status: 200, body: answerTo(call) };
				}
				firstSendingCame.resolve();
				await firstSendingLetGo.promise;
				return "break";
			},
		);
		const heldLong = { PORTAL_SCRIPT_TIMEOUT: "30", ...QUICK_WAITS };
		const waiting = await repositories.commit(clone, "AP-1: waits", heldLong);

		await firstSendingCame.promise;
		const noted = await repositories.commit(
			clone,
			"AP-1: noted meanwhile",
			heldLong,
		);
		firstSendingLetGo.resolve();
		await repositories.send(clone);

		assert.deepEqual(
			commitsSent().map((sent) => sent.at(-1)),
			[waiting, waiting, noted],
		);
	});

	for (const status of [400, 500]) {
		test(`a call answered ${status} is not tried again`, async (t) => {
			const { repositories, clone, standIn } = await standInScene(t, () => ({
				status,
				body: { refusal: "Refused by the stand-in." },
			}));
			await noteMainsTip(repositories, clone);
			const sendingsBefore = standIn.statesPosted().length;

			await repositories.send(clone, QUICK_WAITS);

			assert.equal(standIn.statesPosted().length - sendingsBefore, 1);
			assert.deepEqual(notedStates(clone), []);
		});
	}

	test("an empty PORTAL_SCRIPT_WAITS makes one try", async (t) => {
		const { repositories, clone, standIn } = await standInScene(
			t,
			() => "break",
		);
		await noteMainsTip(repositories, clone);
		const sendingsBefore = standIn.statesPosted().length;

		await repositories.send(clone, { PORTAL_SCRIPT_WAITS: "" });

		assert.equal(standIn.statesPosted().length - sendingsBefore, 1);
		assert.deepEqual(notedStates(clone), []);
	});

	for (const unreadable of ["2,x", "2,5,"]) {
		test(`"${unreadable}" as PORTAL_SCRIPT_WAITS is unreadable: the second try comes the design's 2 seconds after the first`, async (t) => {
			const { repositories, clone, standIn } = await standInScene(
				t,
				breakingTheFirstSending(),
			);
			await noteMainsTip(repositories, clone);
			const sendingsBefore = standIn.statesPosted().length;

			await repositories.send(clone, { PORTAL_SCRIPT_WAITS: unreadable });

			const [first, second] = standIn.statesPosted().slice(sendingsBefore);
			assert.ok(second, "no second try came");
			assert.ok(second.at - (first?.at ?? 0) >= DESIGNS_FIRST_WAIT_MS);
			assert.deepEqual(notedStates(clone), []);
		});
	}

	test('" 0.1, 0.1" as PORTAL_SCRIPT_WAITS is read: three tries in all', async (t) => {
		const { repositories, clone, standIn } = await standInScene(
			t,
			() => "break",
		);
		await noteMainsTip(repositories, clone);
		const sendingsBefore = standIn.statesPosted().length;

		await repositories.send(clone, { PORTAL_SCRIPT_WAITS: " 0.1, 0.1" });

		assert.equal(standIn.statesPosted().length - sendingsBefore, 3);
	});
});
