import assert from "node:assert/strict";
import { type TestContext, test } from "node:test";
import { ProjectPass } from "../../src/telegram/project-pass.ts";
import {
	type Answer,
	handoffSections,
	noon,
	type Portal,
	task,
} from "../api/portal.ts";
import {
	commitId,
	main,
	originMain,
	sendState,
	stateCommit,
} from "../api/repository-states.ts";
import { whatHappened } from "./message-text.ts";
import { SenderScene } from "./sender-scene.ts";
import { CHAT } from "./telegram-portal.ts";

// The lines a pass sends for each kind of entry, word for word. Each test
// turns AP on at noon, so that what was done at noon is not sent, and acts a
// minute later.

const CLOSING_NOTE =
	"The vision and the scope now say what the portal does on Telegram.\nThe human agreed both.";

type Step = (portal: Portal) => Promise<unknown>;

const nothing: Step = async () => {};

const claimTask: Step = async (portal) => {
	await portal.post("/projects/AP/items", task("The first task"));
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
};

// The scene, after the steps before the turn at noon and the act at minute 1.
async function sceneAfter(
	context: TestContext,
	before: Step,
	act: Step,
): Promise<SenderScene> {
	const scene = await SenderScene.start(context);
	await before(scene.portal);
	await scene.turnOn();
	scene.portal.atMinute(1);
	await act(scene.portal);
	return scene;
}

function silent(text: string) {
	return { chat_id: CHAT, text, disable_notification: true };
}

const commit = commitId("c1");

const KINDS: ReadonlyArray<{
	readonly kind: string;
	readonly before: Step;
	readonly act: Step;
	readonly message: object;
}> = [
	{
		kind: "a session took the lead",
		before: nothing,
		act: (portal) => portal.post("/projects/AP/lead", { agent: "Claude Code" }),
		message: silent(whatHappened("Session 2\n👋 took the lead")),
	},
	{
		kind: "a session handed off",
		before: nothing,
		act: (portal) =>
			portal.post("/projects/AP/sessions/1/handoff", handoffSections()),
		message: silent(whatHappened("Session 1\n🏁 handed off\nWhat was done.")),
	},
	{
		kind: "a session was found dead",
		before: nothing,
		act: async (portal) => portal.atMinute(31),
		message: {
			chat_id: CHAT,
			text: whatHappened("Session 1\n⚠️ was found dead"),
		},
	},
	{
		kind: "a work item was claimed",
		before: (portal) =>
			portal.post("/projects/AP/items", task("The design of the switch")),
		act: (portal) =>
			portal.post("/projects/AP/items/AP-1/claim", { session: 1 }),
		message: silent(
			whatHappened("Session 1\n▶️ claimed AP-1 (The design of the switch)"),
		),
	},
	{
		kind: "a work item was finished, with its closing note",
		before: claimTask,
		act: (portal) =>
			portal.post("/projects/AP/items/AP-1/finish", {
				session: 1,
				closingNote: CLOSING_NOTE,
			}),
		message: silent(
			whatHappened(
				"Session 1\n✅ finished AP-1 (The first task)\nThe vision and the scope now say what the portal does on Telegram.",
			),
		),
	},
	{
		kind: "a defect was filed",
		before: nothing,
		act: (portal) =>
			portal.post("/projects/AP/items", {
				kind: "defect",
				title: "The switch forgets its turn",
				description: "",
				session: 1,
			}),
		message: silent(
			whatHappened(
				"Session 1\n🐞 filed the defect AP-1 (The switch forgets its turn)",
			),
		),
	},
	{
		kind: "commits were pushed",
		before: (portal) =>
			sendState(portal, [stateCommit(commit, [])], [main(commit)]),
		act: (portal) => sendState(portal, [], [main(commit), originMain(commit)]),
		message: silent(whatHappened("⬆️ 1 commit was pushed to origin/main")),
	},
];

for (const { kind, before, act, message } of KINDS) {
	test(`${kind}: one message with its line`, async (context) => {
		const scene = await sceneAfter(context, before, act);

		await scene.pass();

		assert.deepEqual(scene.messages(), [message]);
	});
}

test("a session came back: one message with its line", async (context) => {
	const scene = await sceneAfter(context, nothing, async (portal) =>
		portal.atMinute(31),
	);
	await scene.pass();
	scene.forgetCalls();
	scene.portal.atMinute(32);
	await scene.portal.get("/projects/AP/activity?session=1");

	await scene.pass();

	assert.deepEqual(scene.messages(), [
		silent(whatHappened("Session 1\n↩️ came back")),
	]);
});

// Session 1 starts a retrospective and makes the kind 1.
const startWithKind: Step = async (portal) => {
	await portal.post("/projects/AP/retrospectives", { session: 1 });
	await portal.post("/projects/AP/retrospectives/kinds", {
		session: 1,
		name: "a rule with a gap",
		belongs: "a rule that leaves a case unsaid",
	});
};

const putIntoEffect: Step = (portal) =>
	portal.post("/projects/AP/retrospectives/suggestions/1/state", {
		session: 1,
		state: "in-effect",
		commit: "1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b",
	});

// Suggestion 1 put into effect by retrospective 1, which session 1 then
// closes to start retrospective 2, the one that may judge it.
const suggestionInEffect: Step = async (portal) => {
	await startWithKind(portal);
	await suggestOne(portal);
	await putIntoEffect(portal);
	const { body } = await portal.get("/projects/AP/retrospectives");
	await portal.post(
		`/projects/AP/items/${body.retrospectives[0].item}/finish`,
		{
			session: 1,
		},
	);
	await portal.post("/projects/AP/retrospectives", { session: 1 });
};

const suggestOne: Step = (portal) =>
	portal.post("/projects/AP/retrospectives/suggestions", {
		session: 1,
		text: "The brief says what a missing field gets.",
		kind: 1,
	});

const NOT_SENT: ReadonlyArray<readonly [string, Step, Step]> = [
	[
		"note-added",
		(portal) => portal.post("/projects/AP/items", task("The first task")),
		(portal) =>
			portal.post("/projects/AP/items/AP-1/note", {
				text: "A note.",
				session: 1,
			}),
	],
	[
		"finding-recorded",
		claimTask,
		(portal) =>
			portal.post("/projects/AP/items/AP-1/finding", {
				foundBy: "reviewer",
				text: "A held claim is not refused.",
				countsAgainst: "main",
				session: 1,
			}),
	],
	[
		"findings-sorted",
		async (portal) => {
			await claimTask(portal);
			await portal.post("/projects/AP/items/AP-1/finding", {
				foundBy: "reviewer",
				text: "A held claim is not refused.",
				countsAgainst: "main",
			});
			await portal.post("/projects/AP/retrospectives", { session: 1 });
			await portal.post("/projects/AP/retrospectives/kinds", {
				session: 1,
				name: "a rule with a gap",
				belongs: "a rule that leaves a case unsaid",
			});
		},
		(portal) =>
			portal.post("/projects/AP/retrospectives/sort", {
				session: 1,
				findings: [{ item: "AP-1", number: 1, kind: 1 }],
			}),
	],
	["suggestion-made", startWithKind, suggestOne],
	[
		"suggestion-state-set",
		async (portal) => {
			await startWithKind(portal);
			await suggestOne(portal);
		},
		putIntoEffect,
	],
];

for (const [what, before, act] of NOT_SENT) {
	test(`an entry of ${what} is not sent`, async (context) => {
		const sent = await sentAfterNewest(context, before, act);

		assert.equal(sent.newest.what, what);
		assert.deepEqual(sent.messages, []);
	});
}

for (const state of ["helped", "withdrawn"] as const) {
	test(`an entry of a suggestion judged ${state} is not sent`, async (context) => {
		const sent = await sentAfterNewest(context, suggestionInEffect, (portal) =>
			portal.post("/projects/AP/retrospectives/suggestions/1/state", {
				session: 1,
				state,
				why: "The figure said so.",
			}),
		);

		assert.equal(sent.newest.what, "suggestion-state-set");
		assert.equal(sent.newest.state, state);
		assert.deepEqual(sent.messages, []);
	});
}

// The newest entry of the feed after the act, and the messages a pass sends
// then.
async function sentAfterNewest(
	context: TestContext,
	before: Step,
	act: Step,
): Promise<{ readonly newest: Answer["body"]; readonly messages: unknown }> {
	const scene = await sceneAfter(context, before, act);
	const { body } = await scene.portal.get("/projects/AP/activity");
	await scene.pass();
	return { newest: body.feed[0], messages: scene.messages() };
}

// A turn is always at or before the time the switch is on since, so the
// pass is handed an earlier one to show that the kind alone keeps it out.
test("an entry of a turn of the switch is not sent", async (context) => {
	const scene = await SenderScene.start(context);
	await scene.turnOn();
	scene.portal.atMinute(1);
	const { body } = await scene.portal.get("/projects/AP/activity");
	assert.equal(body.feed[0].what, "telegram-switched");

	const pass = new ProjectPass({
		project: { key: "AP", name: "Agents Portal" },
		answer: body,
		onSince: noon.subtract({ minutes: 1 }),
		kept: undefined,
	});

	assert.deepEqual(
		pass.findMessage()?.text,
		whatHappened("Session 1\n👋 took the lead"),
	);
});

test("a finish whose closing note was recorded a moment before it has the note's second line", async (context) => {
	const scene = await sceneAfter(context, claimTask, async (portal) => {
		portal.moveClockOnEachReading(Temporal.Duration.from({ milliseconds: 1 }));
		await portal.post("/projects/AP/items/AP-1/finish", {
			session: 1,
			closingNote: CLOSING_NOTE,
		});
	});
	const { body } = await scene.portal.get("/projects/AP/activity");
	const [finish, note] = body.feed;
	assert.ok(finish.at > note.at, "the note is older than the finish");

	await scene.pass();

	assert.deepEqual(scene.sentTexts(), [
		whatHappened(
			"Session 1\n✅ finished AP-1 (The first task)\nThe vision and the scope now say what the portal does on Telegram.",
		),
	]);
});

test("a finish with no closing note has one line", async (context) => {
	const scene = await sceneAfter(context, claimTask, (portal) =>
		portal.post("/projects/AP/items/AP-1/finish", { session: 1 }),
	);

	await scene.pass();

	assert.deepEqual(scene.sentTexts(), [
		whatHappened("Session 1\n✅ finished AP-1 (The first task)"),
	]);
});

test("a finish that follows a note of another work item has one line", async (context) => {
	const scene = await sceneAfter(context, claimTask, async (portal) => {
		await portal.post("/projects/AP/items", task("The second task"));
		await portal.post("/projects/AP/items/AP-2/note", {
			text: "A note of the second task.",
			session: 1,
		});
		await portal.post("/projects/AP/items/AP-1/finish", { session: 1 });
	});

	await scene.pass();

	assert.deepEqual(scene.sentTexts(), [
		whatHappened("Session 1\n✅ finished AP-1 (The first task)"),
	]);
});

test("a handoff takes the first entry of its done, without its list mark", async (context) => {
	const scene = await sceneAfter(context, nothing, (portal) =>
		portal.post("/projects/AP/sessions/1/handoff", {
			...handoffSections(),
			done: "\n  - The switch is built.\n- The page shows it.",
		}),
	);

	await scene.pass();

	assert.deepEqual(scene.sentTexts(), [
		whatHappened("Session 1\n🏁 handed off\nThe switch is built."),
	]);
});

test("a handoff whose done is empty has one line", async (context) => {
	const scene = await sceneAfter(context, nothing, (portal) =>
		portal.post("/projects/AP/sessions/1/handoff", {
			...handoffSections(),
			done: "",
		}),
	);

	await scene.pass();

	assert.deepEqual(scene.sentTexts(), [
		whatHappened("Session 1\n🏁 handed off"),
	]);
});

// The sentence before the title is "claimed AP-1 (", 14 characters, and ")"
// ends it. The mark and the session's line are not counted in the 300.
const BEFORE_TITLE = "claimed AP-1 (";

const MARK = "▶️ ";

const CUTS: ReadonlyArray<readonly [string, number, string]> = [
	["a line of 300 characters is whole", 300, ")"],
	["a line of 301 characters is cut to 299 and …", 301, "…"],
];

for (const [what, lineLength, ending] of CUTS) {
	test(what, async (context) => {
		const title = "é".repeat(lineLength - BEFORE_TITLE.length - 1);
		const scene = await sceneAfter(
			context,
			(portal) => portal.post("/projects/AP/items", task(title)),
			(portal) => portal.post("/projects/AP/items/AP-1/claim", { session: 1 }),
		);

		await scene.pass();

		const [text = ""] = scene.sentTexts();
		const sentence = text.split("\n").at(-1)?.slice(MARK.length) ?? "";
		const characters = Array.from(sentence);
		assert.equal(characters.length, Math.min(lineLength, 300));
		assert.equal(characters.at(-1), ending);
		assert.ok(sentence.startsWith(BEFORE_TITLE));
	});
}

test("each of the two lines of an entry is cut alone", async (context) => {
	const scene = await sceneAfter(
		context,
		async (portal) => {
			await portal.post("/projects/AP/items", task("t".repeat(300)));
			await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
		},
		(portal) =>
			portal.post("/projects/AP/items/AP-1/finish", {
				session: 1,
				closingNote: `${"n".repeat(400)}\nMore.`,
			}),
	);

	await scene.pass();

	const finishedBefore = "finished AP-1 (";
	assert.deepEqual(scene.sentTexts(), [
		whatHappened(
			`Session 1\n✅ ${finishedBefore}${"t".repeat(299 - finishedBefore.length)}…\n${"n".repeat(299)}…`,
		),
	]);
});

test("a title with <b>, & and two spaces in a row reads as written, with one space", async (context) => {
	const scene = await sceneAfter(
		context,
		(portal) =>
			portal.post("/projects/AP/items", task("Show <b> &  &amp; as text")),
		(portal) => portal.post("/projects/AP/items/AP-1/claim", { session: 1 }),
	);

	await scene.pass();

	assert.deepEqual(scene.sentTexts(), [
		whatHappened("Session 1\n▶️ claimed AP-1 (Show <b> & &amp; as text)"),
	]);
});

test("a session's line has its name after its number, as the record has it now", async (context) => {
	const scene = await sceneAfter(context, nothing, async (portal) => {
		await portal.post("/projects/AP/items", task("The first task"));
		await portal.post("/projects/AP/items/AP-1/claim", {
			session: 1,
			sessionName: "telegram formatting",
		});
	});

	await scene.pass();

	assert.deepEqual(scene.sentTexts(), [
		whatHappened(
			"Session 1 · telegram formatting\n▶️ claimed AP-1 (The first task)",
		),
	]);
});
