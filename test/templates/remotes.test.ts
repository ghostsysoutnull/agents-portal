import assert from "node:assert/strict";
import { after, before, describe, type TestContext, test } from "node:test";
import { Repositories } from "./repositories.ts";
import {
	commitOf,
	install,
	sceneWithPortal,
	writeNotedState,
} from "./scene.ts";
import {
	type Answering,
	type Call,
	StandInPortal,
	takeEveryState,
} from "./stand-in-portal.ts";

const ENGINE = "https://github.com/ada/engine";

// A made-up word where a password or a token would stand.
const SECRET = "hunter-word";

type Remote = { readonly name: string; readonly web: string };

// Each address of a remote, and the web address the script sends for it, or
// "none" when the address is not on GitHub.
const addresses: ReadonlyArray<readonly [string, string]> = [
	["https://github.com/ada/engine", ENGINE],
	["https://github.com/ada/engine.git", ENGINE],
	["https://ada@github.com/ada/engine.git", ENGINE],
	[`https://ada:${SECRET}@github.com/ada/engine.git`, ENGINE],
	["http://github.com/ada/engine", ENGINE],
	["ssh://git@github.com/ada/engine.git", ENGINE],
	["ssh://git@github.com:22/ada/engine", ENGINE],
	["ssh://github.com/ada/engine", ENGINE],
	["git://github.com/ada/engine.git", ENGINE],
	["git@github.com:ada/engine.git", ENGINE],
	["github.com:ada/engine.git", ENGINE],
	["https://github.com/ada/engine/", ENGINE],
	["git@github.com:ada/engine.git/", ENGINE],
	["https://GitHub.com/ada/engine", ENGINE],
	["git@GITHUB.COM:ada/engine", ENGINE],
	[
		"https://github.com/Ada.Love_lace-1/En.gi_ne-2",
		"https://github.com/Ada.Love_lace-1/En.gi_ne-2",
	],
	["https://github.com/ada/engine.git.git", `${ENGINE}.git`],
	["a:b@github.com:ada/engine", "none"],
	["https://x?@github.com/ada/engine", "none"],
	["https://x#@github.com/ada/engine", "none"],
	["https://gitlab.com/ada/engine", "none"],
	["https://github.com.example.org/ada/engine", "none"],
	["example.org/github.com/ada/engine", "none"],
	["/home/ada/engine.git", "none"],
	["https://github.com/ada", "none"],
	["https://github.com/ada/engine/tree", "none"],
	["https://github.com:8443/ada/engine", "none"],
	["https://github.com/ada/.git", "none"],
	["https://github.com/../engine", "none"],
	["https://github.com/ada/.", "none"],
	["https://github.com/ada/..git", "none"],
	["ssh://git@github.com:/ada/engine", "none"],
	["HTTPS://github.com/ada/engine", "none"],
	["https://gıthub.com/ada/engine", "none"],
	["https://GİTHUB.com/ada/engine", "none"],
];

// The name of the remote of each address: its place, so that the names sort
// in the order of the addresses.
function remoteName(place: number): string {
	return `r${String(place).padStart(2, "0")}`;
}

async function standInFor(t: TestContext, answer: Answering = takeEveryState) {
	const standIn = await StandInPortal.start(answer);
	const repositories = new Repositories();
	t.after(async () => {
		await standIn.stop();
		repositories.remove();
	});
	await repositories.remote();
	const clone = await repositories.clone("work", standIn.mcpUrl());
	return { standIn, repositories, clone };
}

function remotesOf(call: Call | undefined): readonly Remote[] {
	assert.ok(call, "a state was sent");
	return call.body.remotes;
}

function lastRemotesSent(standIn: StandInPortal): readonly Remote[] {
	return remotesOf(standIn.statesPosted().at(-1));
}

describe("the script, each address of a remote", () => {
	let sent: readonly Remote[] = [];
	let body = "";
	let finish = async () => {};

	before(async () => {
		const standIn = await StandInPortal.start();
		const repositories = new Repositories();
		finish = async () => {
			await standIn.stop();
			repositories.remove();
		};
		const clone = await repositories.emptyClone("work", standIn.mcpUrl());
		for (const [place, [address]] of addresses.entries()) {
			await repositories.git(
				clone,
				"remote",
				"add",
				remoteName(place),
				address,
			);
		}
		await install(repositories, clone);
		const [state] = standIn.statesPosted();
		sent = remotesOf(state);
		body = JSON.stringify(state?.body);
	});

	after(() => finish());

	for (const [place, [address, web]] of addresses.entries()) {
		test(`${address} is sent as ${web}`, () => {
			const remote = sent.find(({ name }) => name === remoteName(place));

			assert.equal(remote?.web ?? "none", web);
		});
	}

	test("nothing of a user or a password leaves the clone", () => {
		assert.doesNotMatch(body, new RegExp(`${SECRET}|ada@|git@`));
	});
});

test("a clone with one remote on GitHub and one in a folder sends the first alone", async (t) => {
	const { standIn, repositories, clone } = await standInFor(t);
	await repositories.git(clone, "remote", "add", "github", `${ENGINE}.git`);

	await install(repositories, clone);

	assert.deepEqual(lastRemotesSent(standIn), [{ name: "github", web: ENGINE }]);
});

test("two remotes on GitHub are sent in the order of their names", async (t) => {
	const { standIn, repositories, clone } = await standInFor(t);
	const fork = "https://github.com/grace/engine";
	await repositories.git(clone, "remote", "add", "zeta", `${fork}.git`);
	await repositories.git(clone, "remote", "add", "Zeta", `${ENGINE}.git`);
	await repositories.git(clone, "remote", "add", "alpha", `${ENGINE}.git`);

	await install(repositories, clone);

	assert.deepEqual(lastRemotesSent(standIn), [
		{ name: "Zeta", web: ENGINE },
		{ name: "alpha", web: ENGINE },
		{ name: "zeta", web: fork },
	]);
});

test("a clone with no remote on GitHub sends an empty list", async (t) => {
	const { standIn, repositories, clone } = await standInFor(t);

	await install(repositories, clone);

	assert.deepEqual(lastRemotesSent(standIn), []);
});

test("install sends the remotes in its first state", async (t) => {
	const { standIn, repositories, clone } = await standInFor(t);
	await repositories.git(clone, "remote", "add", "github", `${ENGINE}.git`);

	await install(repositories, clone);

	assert.deepEqual(remotesOf(standIn.statesPosted()[0]), [
		{ name: "github", web: ENGINE },
	]);
});

test("a state noted before a remote was added is sent with it", async (t) => {
	const { standIn, repositories, clone } = await standInFor(t);
	const tip = await repositories.commit(clone, "AP-1: a change");
	await install(repositories, clone);
	writeNotedState(clone, 1, { "refs/heads/main": tip });

	await repositories.git(clone, "remote", "add", "github", `${ENGINE}.git`);
	await repositories.send(clone);

	assert.deepEqual(lastRemotesSent(standIn), [{ name: "github", web: ENGINE }]);
});

// git 2.53 does not fail here: get-url prints the remote's own name, which is
// no address on GitHub.
test("a remote with no address in the clone's settings is left out, and the others are sent", async (t) => {
	const { standIn, repositories, clone } = await standInFor(t);
	await repositories.git(clone, "remote", "add", "github", `${ENGINE}.git`);
	await repositories.git(
		clone,
		"config",
		"remote.bare.fetch",
		"+refs/heads/*:refs/remotes/bare/*",
	);

	await install(repositories, clone);

	assert.deepEqual(lastRemotesSent(standIn), [{ name: "github", web: ENGINE }]);
});

test("a remote added after the try's start, before the portal says where its branches stand, is not in the sending that follows", async (t) => {
	let addRemoteToClone = async () => {};
	const { standIn, repositories, clone } = await standInFor(t, async (call) => {
		if (call.method === "GET" && call.path.endsWith("/repository")) {
			await addRemoteToClone();
		}
		return takeEveryState(call);
	});
	addRemoteToClone = async () => {
		await repositories.git(clone, "remote", "add", "late", `${ENGINE}.git`);
	};

	await install(repositories, clone);

	assert.deepEqual(lastRemotesSent(standIn), []);
});

test("the second sending of a try has the remotes of the first, though a remote was added between them", async (t) => {
	let addRemoteToClone = async () => {};
	let sendings = 0;
	const { standIn, repositories, clone } = await standInFor(t, async (call) => {
		if (call.method === "POST" && ++sendings === 1) {
			await addRemoteToClone();
			return { status: 409, body: { refusal: "The portal lacks a commit." } };
		}
		return takeEveryState(call);
	});
	addRemoteToClone = async () => {
		await repositories.git(clone, "remote", "add", "late", `${ENGINE}.git`);
	};

	await install(repositories, clone);

	assert.deepEqual(
		standIn.statesPosted().map((state) => state.body.remotes),
		[[], []],
	);
});

test("from a clone through to the answer, a pushed commit has its page on GitHub", async (t) => {
	const { portal, repositories } = await sceneWithPortal(t);
	const remote = await repositories.remote();
	const clone = await repositories.clone("work", portal.mcpUrl());
	await repositories.git(clone, "remote", "set-url", "origin", `${ENGINE}.git`);
	await repositories.git(clone, "config", "remote.origin.pushurl", remote);
	await install(repositories, clone);

	const commit = await repositories.commit(clone, "AP-1: a change");
	await repositories.git(clone, "push", "-q", "origin", "main");
	await repositories.send(clone);

	assert.equal(
		(await commitOf(portal, commit)).web,
		`${ENGINE}/commit/${commit}`,
	);
});
