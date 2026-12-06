import assert from "node:assert/strict";
import {
	existsSync,
	mkdirSync,
	readFileSync,
	statSync,
	writeFileSync,
} from "node:fs";
import { afterEach, test } from "node:test";
import { ConnectionFile } from "../../src/telegram/connection-file.ts";
import {
	addressWithNothing,
	answered,
	refused,
	StandInTelegram,
	type TelegramAnswering,
} from "./stand-in-telegram.ts";
import {
	BOT,
	KEY,
	privateMessage,
	TelegramScene,
	type TelegramScript,
	telegramOf,
} from "./telegram-scene.ts";

const OLDER = {
	token: "999:older-key",
	chat: 7,
	bot: "older_bot",
	account: "Old Account",
};

const WHERE_THE_SWITCH_IS =
	"Turn Telegram on for a project at the top of its Activity page.";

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

// Telegram with one message from Anna while connect waits.
function withAnnasMessage(script: TelegramScript = {}): TelegramAnswering {
	return telegramOf({ waiting: [answered([privateMessage(1)])], ...script });
}

function writeOlder(): string {
	new ConnectionFile(scene.connectionFile).write(OLDER);
	return readFileSync(scene.connectionFile, "utf8");
}

test("connect with a yes prints its lines in order, the questions included", async () => {
	const status = await scene.connect(await startTelegram(withAnnasMessage()), [
		KEY,
		"y",
	]);

	assert.equal(status, 0);
	assert.equal(
		scene.textOf("output"),
		[
			"The bot's key: The bot is @portal_bot.",
			"Send @portal_bot any message from your Telegram account now. This waits for 2 minutes.",
			"A message came from Anna. Is this you? [y/N] Connected to @portal_bot, in the chat with Anna.",
			WHERE_THE_SWITCH_IS,
			"",
		].join("\n"),
	);
	assert.equal(scene.textOf("error"), "");
});

test("connect with a yes writes the four keys", async () => {
	await scene.connect(await startTelegram(withAnnasMessage()), [KEY, "y"]);

	assert.deepEqual(new ConnectionFile(scene.connectionFile).read(), {
		kind: "connected",
		connection: { token: KEY, chat: 1001, bot: BOT, account: "Anna" },
	});
});

test("connect sends the first message to the human's chat", async () => {
	await scene.connect(await startTelegram(withAnnasMessage()), [KEY, "y"]);

	assert.deepEqual(
		telegram?.callsOf("sendMessage").map((call) => call.body),
		[{ chat_id: 1001, text: "The Agents Portal is connected." }],
	);
});

test("connect calls Telegram with the key it was given", async () => {
	await scene.connect(await startTelegram(withAnnasMessage()), [KEY, "y"]);

	assert.ok(telegram?.calls.every((call) => call.token === KEY));
});

for (const answer of ["n", ""]) {
	test(`already connected, the answer "${answer}" leaves the same bytes`, async () => {
		const older = writeOlder();

		const status = await scene.connect(
			await startTelegram(withAnnasMessage()),
			[answer],
		);

		assert.equal(status, 0);
		assert.equal(
			scene.text(),
			"The portal is connected to @older_bot, in the chat with Old Account.\nReplace it? [y/N] Nothing was changed.\n",
		);
		assert.equal(readFileSync(scene.connectionFile, "utf8"), older);
	});
}

for (const answer of ["y", "Y"]) {
	test(`already connected, the answer "${answer}" replaces the file`, async () => {
		writeOlder();

		await scene.connect(await startTelegram(withAnnasMessage()), [
			answer,
			KEY,
			"y",
		]);

		const reading = new ConnectionFile(scene.connectionFile).read();
		assert.equal(reading.kind === "connected" && reading.connection.token, KEY);
	});
}

test("already connected, a yes and then a key Telegram does not know leave the same bytes", async () => {
	const older = writeOlder();

	await scene.connect(
		await startTelegram(telegramOf({ me: refused(401, "Unauthorized") })),
		["y", KEY],
	);

	assert.equal(readFileSync(scene.connectionFile, "utf8"), older);
});

test("already connected, a yes and then a refused message leave the same bytes", async () => {
	const older = writeOlder();

	await scene.connect(
		await startTelegram(
			withAnnasMessage({ sending: refused(403, "Forbidden: bot was blocked") }),
		),
		["y", KEY, "y"],
	);

	assert.equal(readFileSync(scene.connectionFile, "utf8"), older);
});

test("a file that cannot be read is not asked about, and is replaced", async () => {
	writeFileSync(scene.connectionFile, "not json");

	const status = await scene.connect(await startTelegram(withAnnasMessage()), [
		KEY,
		"y",
	]);

	assert.equal(status, 0);
	assert.ok(scene.text().startsWith("The bot's key: "));
	assert.equal(
		new ConnectionFile(scene.connectionFile).read().kind,
		"connected",
	);
});

test("a file the user may not read is not asked about, and is replaced", async () => {
	writeFileSync(scene.connectionFile, "{}", { mode: 0o000 });

	const status = await scene.connect(await startTelegram(withAnnasMessage()), [
		KEY,
		"y",
	]);

	assert.equal(status, 0);
	assert.ok(scene.text().startsWith("The bot's key: "));
	assert.equal(
		new ConnectionFile(scene.connectionFile).read().kind,
		"connected",
	);
});

test("a folder at the file's path is not asked about, and ends connect at step 8 with the folder still there", async () => {
	mkdirSync(scene.connectionFile);

	const status = await scene.connect(await startTelegram(withAnnasMessage()), [
		KEY,
		"y",
	]);

	assert.equal(status, 1);
	assert.ok(scene.text().startsWith("The bot's key: "));
	assert.equal(
		scene.textOf("error"),
		`The connection could not be kept: ${scene.connectionFile} cannot be written. Nothing was changed.\n`,
	);
	assert.equal(telegram?.callsOf("sendMessage").length, 1);
	assert.equal(statSync(scene.connectionFile).isDirectory(), true);
	assert.equal(existsSync(`${scene.connectionFile}.new`), false);
});

test("connect ended at step 8 does not say where the switch is", async () => {
	mkdirSync(scene.connectionFile);

	await scene.connect(await startTelegram(withAnnasMessage()), [KEY, "y"]);

	assert.doesNotMatch(scene.text(), /Activity page/);
});

// Each ending of steps 2 to 7: its answers, its Telegram, and its one line.
type Ending = {
	readonly name: string;
	readonly answers: readonly string[];
	// Where Telegram is: a stand-in that follows the script, or nothing.
	readonly telegram: TelegramScript | "nothing listens";
	readonly line: string;
};

const ENDINGS: readonly Ending[] = [
	{
		name: "no key",
		answers: [""],
		telegram: {},
		line: "No key was given. Nothing was changed.",
	},
	{
		name: "a key of spaces alone",
		answers: ["   "],
		telegram: {},
		line: "No key was given. Nothing was changed.",
	},
	{
		name: "getMe refused with 401",
		answers: [KEY],
		telegram: { me: refused(401, "Unauthorized") },
		line: "Telegram does not know this key. Nothing was changed.",
	},
	{
		name: "getMe refused with 404",
		answers: [KEY],
		telegram: { me: refused(404, "Not Found") },
		line: "Telegram does not know this key. Nothing was changed.",
	},
	{
		name: "getMe refused with 429",
		answers: [KEY],
		telegram: { me: refused(429, "Too Many Requests") },
		line: "Telegram refused: Too Many Requests. Nothing was changed.",
	},
	{
		name: "getMe not reached",
		answers: [KEY],
		telegram: "nothing listens",
		line: "Telegram could not be reached. Nothing was changed.",
	},
	{
		name: "409 when what was written before is left out",
		answers: [KEY],
		telegram: {
			earlier: refused(409, "Conflict: terminated by other getUpdates"),
		},
		line: "Another program is reading this bot's messages. Nothing was changed.",
	},
	{
		name: "another code when what was written before is left out",
		answers: [KEY],
		telegram: { earlier: refused(500, "Internal Server Error") },
		line: "Telegram refused: Internal Server Error. Nothing was changed.",
	},
	{
		name: "not reached when what was written before is left out",
		answers: [KEY],
		telegram: { earlier: "not json" },
		line: "Telegram could not be reached. Nothing was changed.",
	},
	{
		name: "refused while waiting",
		answers: [KEY],
		telegram: { waiting: [refused(409, "Conflict")] },
		line: "Another program is reading this bot's messages. Nothing was changed.",
	},
	{
		name: "not reached while waiting",
		answers: [KEY],
		telegram: { waiting: ["not json"] },
		line: "Telegram could not be reached. Nothing was changed.",
	},
	{
		name: "time over",
		answers: [KEY],
		telegram: {},
		line: "No message came in 2 minutes. Nothing was changed.",
	},
	{
		name: "a refused message",
		answers: [KEY, "y"],
		telegram: {
			waiting: [answered([privateMessage(1)])],
			sending: refused(403, "Forbidden: bot was blocked by the user"),
		},
		line: "The message could not be sent: Forbidden: bot was blocked by the user. Nothing was changed.",
	},
	{
		name: "the message not reached",
		answers: [KEY, "y"],
		telegram: {
			waiting: [answered([privateMessage(1)])],
			sending: "never",
		},
		line: "The message could not be sent: Telegram could not be reached. Nothing was changed.",
	},
];

for (const ending of ENDINGS) {
	test(`connect ends with status 1 on ${ending.name}, its line on the error output and no file`, async () => {
		const apiUrl =
			ending.telegram === "nothing listens"
				? await addressWithNothing()
				: await startTelegram(telegramOf(ending.telegram));

		const status = await scene.connect(apiUrl, ending.answers);

		assert.equal(status, 1);
		assert.equal(scene.textOf("error"), `${ending.line}\n`);
		assert.equal(existsSync(scene.connectionFile), false);
		assert.doesNotMatch(scene.text(), /secret-key/);
	});
}

for (const ending of ENDINGS) {
	test(`connect ended on ${ending.name} does not say where the switch is`, async () => {
		const apiUrl =
			ending.telegram === "nothing listens"
				? await addressWithNothing()
				: await startTelegram(telegramOf(ending.telegram));

		await scene.connect(apiUrl, ending.answers);

		assert.doesNotMatch(scene.text(), /Activity page/);
	});
}
