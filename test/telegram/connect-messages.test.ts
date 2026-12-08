import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { ConnectionFile } from "../../src/telegram/connection-file.ts";
import {
	answered,
	later,
	StandInTelegram,
	type TelegramAnswering,
	type TelegramReply,
} from "./stand-in-telegram.ts";
import {
	ANNA,
	groupMessage,
	isDropping,
	KEY,
	privateMessage,
	SHORT_WAITS,
	TelegramScene,
	telegramOf,
} from "./telegram-scene.ts";

const BRUNO = { first_name: "Bruno", last_name: "Costa", username: "bruno" };

let scene = new TelegramScene();
let telegram: StandInTelegram | undefined;
afterEach(async () => {
	await telegram?.stop();
	telegram = undefined;
	scene.remove();
	scene = new TelegramScene();
});

async function startTelegram(answer: TelegramAnswering): Promise<string> {
	telegram = await StandInTelegram.start(answer);
	return telegram.url();
}

// The calls of the wait: neither the one that leaves out what was written
// before, nor the one that drops what was read once the human said yes.
function waitingCalls() {
	return (telegram?.callsOf("getUpdates") ?? []).filter(
		({ body }) => body.timeout !== 0,
	);
}

function accountInFile(): string | undefined {
	const reading = new ConnectionFile(scene.connectionFile).read();
	return reading.kind === "connected" ? reading.connection.account : undefined;
}

function questionsAsked(): string[] {
	return scene.written
		.map(({ text }) => text)
		.filter((text) => text.startsWith("A message came from"));
}

test("a message written before connect started is not offered", async () => {
	const url = await startTelegram(
		telegramOf({ earlier: answered([privateMessage(41)]) }),
	);

	// A "yes" ready, so that an offered message ends connect at once.
	await scene.connect(url, [KEY, "y"]);

	assert.deepEqual(questionsAsked(), []);
	assert.equal(waitingCalls()[0]?.body.offset, 42);
});

test("with nothing written before, the first call of the wait has no offset", async () => {
	await scene.connect(await startTelegram(telegramOf({})), [KEY]);

	assert.equal("offset" in (waitingCalls()[0]?.body ?? {}), false);
});

test("each call of the wait asks for messages alone, for at most the poll wait", async () => {
	await scene.connect(await startTelegram(telegramOf({})), [KEY]);

	assert.deepEqual(waitingCalls()[0]?.body, {
		timeout: 1,
		allowed_updates: ["message"],
	});
});

test("after an answer with updates, the next call starts after its last", async () => {
	const url = await startTelegram(
		telegramOf({ waiting: [answered([groupMessage(5), groupMessage(6)])] }),
	);

	await scene.connect(url, [KEY]);

	assert.equal(waitingCalls()[1]?.body.offset, 7);
});

test("a message in a group and one from a bot are passed over, and the next private one is offered", async () => {
	const fromBot = privateMessage(2, { first_name: "Other", is_bot: true });
	const url = await startTelegram(
		telegramOf({
			waiting: [answered([groupMessage(1), fromBot, privateMessage(3)])],
		}),
	);

	await scene.connect(url, [KEY, "y"]);

	assert.deepEqual(questionsAsked(), [
		"A message came from Anna. Is this you? [y/N] ",
	]);
});

const ACCOUNTS = [
	{ sender: ANNA, account: "Anna" },
	{ sender: { first_name: "Anna", last_name: "Lima" }, account: "Anna Lima" },
	{ sender: BRUNO, account: "Bruno Costa (@bruno)" },
	{
		sender: { first_name: "Carla", username: "carla" },
		account: "Carla (@carla)",
	},
];
for (const { sender, account } of ACCOUNTS) {
	test(`the account of ${JSON.stringify(sender)} is shown as ${account}`, async () => {
		const url = await startTelegram(
			telegramOf({ waiting: [answered([privateMessage(1, sender)])] }),
		);

		await scene.connect(url, [KEY, "y"]);

		assert.equal(accountInFile(), account);
	});
}

test("a no to the first of two messages in one answer offers the second with no call in between", async () => {
	const url = await startTelegram(
		telegramOf({
			waiting: [answered([privateMessage(1), privateMessage(2, BRUNO)])],
		}),
	);

	await scene.connect(url, [KEY, "n", "y"]);

	assert.equal(waitingCalls().length, 1);
	assert.equal(accountInFile(), "Bruno Costa (@bruno)");
});

test("a no and then a second message with a yes: the second account is kept, and the waiting line printed once", async () => {
	const url = await startTelegram(
		telegramOf({
			waiting: [
				answered([privateMessage(1)]),
				answered([privateMessage(2, BRUNO)]),
			],
		}),
	);

	await scene.connect(url, [KEY, "n", "y"]);

	assert.equal(accountInFile(), "Bruno Costa (@bruno)");
	assert.equal(scene.text().match(/This waits for 2 minutes/g)?.length, 1);
	assert.match(scene.text(), /Is this you\? \[y\/N\] Left out\.\n/);
});

// The wait is 400 ms. The "no" comes at 250 ms, and the call after it ends
// at 450 ms with nothing. Only a wait that started anew at the "no" makes
// the call that brings the second message.
test("after a no, the wait starts anew", async () => {
	const waits = {
		...SHORT_WAITS,
		message: Temporal.Duration.from({ milliseconds: 400 }),
	};
	const replies = [
		() => later(250, answered([privateMessage(1)])),
		() => later(200, answered([])),
		() => answered([privateMessage(3, BRUNO)]),
	];
	const url = await startTelegram(
		answerWaiting(() => replies.shift()?.() ?? answered([])),
	);

	const status = await scene.connect(url, [KEY, "n", "y"], waits);

	assert.equal(status, 0);
	assert.equal(accountInFile(), "Bruno Costa (@bruno)");
});

test("a message in the answer of a call open when the wait ended is still offered", async () => {
	const url = await startTelegram(
		answerWaiting(() => later(500, answered([privateMessage(1)]))),
	);

	const status = await scene.connect(url, [KEY, "y"]);

	assert.equal(status, 0);
	assert.equal(accountInFile(), "Anna");
});

// Telegram that answers the calls of the wait as it is told.
function answerWaiting(
	waiting: () => TelegramReply | Promise<TelegramReply>,
): TelegramAnswering {
	const before = telegramOf({});
	return (call) =>
		call.method === "getUpdates" && call.body.offset !== -1 && !isDropping(call)
			? waiting()
			: before(call);
}

test("a key with spaces and a line end around it is kept without them", async () => {
	const url = await startTelegram(
		telegramOf({ waiting: [answered([privateMessage(1)])] }),
	);

	await scene.connect(url, [`  ${KEY} \n`, "y"]);

	const reading = new ConnectionFile(scene.connectionFile).read();
	assert.equal(reading.kind === "connected" && reading.connection.token, KEY);
});

test("an answer of ' y ' is a yes", async () => {
	const url = await startTelegram(
		telegramOf({ waiting: [answered([privateMessage(1)])] }),
	);

	await scene.connect(url, [KEY, " y "]);

	assert.equal(accountInFile(), "Anna");
});

test("input that ends at the key is taken as no key", async () => {
	const status = await scene.connect(await startTelegram(telegramOf({})), []);

	assert.equal(status, 1);
	assert.equal(
		scene.textOf("error"),
		"No key was given. Nothing was changed.\n",
	);
});

test("input that ends at a question is taken as a no", async () => {
	const url = await startTelegram(
		telegramOf({ waiting: [answered([privateMessage(1)])] }),
	);

	await scene.connect(url, [KEY]);

	assert.match(scene.text(), /Is this you\? \[y\/N\] Left out\.\n/);
	assert.equal(accountInFile(), undefined);
});
