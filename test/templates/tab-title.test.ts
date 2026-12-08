import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, type TestContext, test } from "node:test";
import type { Run } from "./repositories.ts";
import { freePort } from "./served-portal.ts";
import { type Reply, StandInPortal } from "./stand-in-portal.ts";
import {
	type PsAnswer,
	psProcess,
	SHORT_PORTAL_TIMEOUT_MS,
	SHORT_PS_TIMEOUT_MS,
	StandInTerminal,
	TabTitleRepository,
	type TabTitleRun,
	type TerminalKind,
} from "./tab-title-script.ts";
import { inTurn } from "./wait-script.ts";

const SESSION = {
	number: 44,
	agent: "Claude Code",
	startedAt: "2026-12-07T12:00:00Z",
	lastSignOfLife: "2026-12-07T12:05:00Z",
};

function sessionReply(session: object): Reply {
	return { status: 200, body: { session: { ...SESSION, ...session } } };
}

const NAMED_SESSION = {
	session: { ...SESSION, name: "session names", state: "live" },
};
const NAMED: Reply = { status: 200, body: NAMED_SESSION };

// JSON nested deeper than Python reads.
const DEPTH = 100_000;
const NESTED_TOO_DEEP = `${"[".repeat(DEPTH)}${"]".repeat(DEPTH)}`;

const SESSION_ADDRESS = "/api/projects/AP/sessions/44";

// The bytes that set a terminal's title.
function titleBytes(title: string): Buffer {
	return Buffer.concat([
		Buffer.from("\u001b]0;"),
		Buffer.from(title, "utf8"),
		Buffer.from("\u0007"),
	]);
}

// A usual chain of processes, as ps names them from the script up: the
// script and a shell with no terminal, then Claude Code with the tab's.
const SCRIPT = psProcess(3001, "?", "python3");
const SHELL = psProcess(3000, "?", "bash");

function claudeCodeOn(terminal: string): PsAnswer {
	return psProcess(2000, terminal, "claude");
}

type Scene = {
	readonly standIn: StandInPortal;
	readonly repository: TabTitleRepository;
};

// A stand-in portal that answers with the replies in their order, and a
// repository registered with it. Both are gone after the test.
async function sceneAnswering(
	context: TestContext,
	...replies: Reply[]
): Promise<Scene> {
	const standIn = await StandInPortal.start(inTurn(...replies));
	context.after(() => standIn.stop());
	const repository = TabTitleRepository.make(context);
	repository.register(standIn.mcpUrl());
	return { standIn, repository };
}

// What the script prints and what the terminal was written, once the
// portal answers so and ps names the terminal as Claude Code's.
async function titleOn(
	context: TestContext,
	reply: Reply,
	run: TabTitleRun = {},
): Promise<{ run: Run; written: Buffer; standIn: StandInPortal }> {
	const terminal = await StandInTerminal.open(context);
	const { standIn, repository } = await sceneAnswering(context, reply);

	const done = await repository.run(["44"], {
		ps: [SCRIPT, SHELL, claudeCodeOn(terminal.name)],
		...run,
	});

	return { run: done, written: await terminal.bytesWritten(), standIn };
}

function printed(line: string, code = 0): Run {
	return { code, stdout: `${line}\n`, stderr: "" };
}

// The argument

const BAD_ARGUMENTS: ReadonlyArray<readonly [string, string[]]> = [
	["0", ["0"]],
	["01", ["01"]],
	["-1", ["-1"]],
	["a space before 1", [" 1"]],
	["1 with a line break", ["1\n"]],
	["a full-width 1", ["１"]],
	["a title", ["44 session names"]],
	["no argument", []],
	["two arguments", ["44", "session"]],
];

for (const [what, args] of BAD_ARGUMENTS) {
	test(`the script given ${what} says what it takes, ends with status 2 and asks nothing`, async (context) => {
		const { standIn, repository } = await sceneAnswering(context, NAMED);

		const run = await repository.run(args, { ps: [SCRIPT] });

		assert.deepEqual(
			run,
			printed(
				"Give the session's number, a whole number from 1, and nothing else.",
				2,
			),
		);
		assert.deepEqual(standIn.calls, []);
		assert.deepEqual(repository.psCalls(), []);
	});
}

// .mcp.json

const NO_REGISTRATION_LINE =
	".mcp.json at the top of the repository has no url of the server agents-portal that ends in /mcp/{project}.";

const BAD_REGISTRATIONS: ReadonlyArray<
	readonly [
		string,
		(repository: TabTitleRepository, standIn: StandInPortal) => void,
	]
> = [
	["missing", () => {}],
	[
		"nested too deep to read",
		(repository) => repository.writeMcpFile(NESTED_TOO_DEEP),
	],
	[
		"with a url of a file, beside a file where the session would be",
		(repository) => {
			const answer = join(repository.top, "api/projects/AP/sessions/44");
			mkdirSync(dirname(answer), { recursive: true });
			writeFileSync(answer, JSON.stringify(NAMED_SESSION));
			repository.register(`file://${repository.top}/mcp/AP`);
		},
	],
	["with a url of data", (repository) => repository.register("data:,x/mcp/AP")],
	["a folder", (repository) => mkdirSync(repository.mcpFile())],
	["not JSON", (repository) => repository.writeMcpFile("{not JSON")],
	[
		"with no server agents-portal",
		(repository, standIn) =>
			repository.writeMcpFile(
				JSON.stringify({ mcpServers: { other: { url: standIn.mcpUrl() } } }),
			),
	],
	[
		"with a url that does not end in /mcp/{project}",
		(repository, standIn) =>
			repository.register(standIn.mcpUrl().replace("/mcp/AP", "/api")),
	],
];

for (const [what, lay] of BAD_REGISTRATIONS) {
	test(`.mcp.json ${what}: the waiting script's line, status 0, and nothing asked`, async (context) => {
		const standIn = await StandInPortal.start(inTurn(NAMED));
		context.after(() => standIn.stop());
		const repository = TabTitleRepository.make(context);
		lay(repository, standIn);

		const run = await repository.run(["44"], { ps: [SCRIPT] });

		assert.deepEqual(run, printed(NO_REGISTRATION_LINE));
		assert.deepEqual(standIn.calls, []);
		assert.deepEqual(repository.psCalls(), []);
	});
}

// The title

const TITLES: ReadonlyArray<readonly [string, object, string]> = [
	[
		"live, with a name",
		{ state: "live", name: "session names" },
		"44 session names",
	],
	[
		"taken for dead, with a name",
		{ state: "dead", name: "session names" },
		"44 session names",
	],
	["live, with no name", { state: "live" }, "session 44"],
	["taken for dead, with no name", { state: "dead" }, "session 44"],
	[
		"ended, with a name",
		{ state: "ended", name: "session names", endedAt: "2026-12-07T13:00:00Z" },
		"44 handed off",
	],
	[
		"ended, with no name",
		{ state: "ended", endedAt: "2026-12-07T13:00:00Z" },
		"44 handed off",
	],
];

for (const [what, session, title] of TITLES) {
	test(`a session ${what}: the tab reads ${title}, and the line says so`, async (context) => {
		const { run, written } = await titleOn(context, sessionReply(session));

		assert.deepEqual(run, printed(`Tab title set: ${title}`));
		assert.deepEqual(written, titleBytes(title));
	});
}

test("the title is written in UTF-8, and the line too, whatever Python's own encoding is", async (context) => {
	const { run, written } = await titleOn(
		context,
		sessionReply({ state: "live", name: "café ✓ 😀" }),
		{ extra: { PYTHONIOENCODING: "ascii" } },
	);

	assert.deepEqual(run, printed("Tab title set: 44 café ✓ 😀"));
	assert.deepEqual(written, titleBytes("44 café ✓ 😀"));
});

test("a name with what a shell reads as its own reaches the title whole", async (context) => {
	const name = "costs $HOME `ls` \\n 'a\" b";

	const { run, written } = await titleOn(
		context,
		sessionReply({ state: "live", name }),
	);

	assert.deepEqual(run, printed(`Tab title set: 44 ${name}`));
	assert.deepEqual(written, titleBytes(`44 ${name}`));
});

const CANNOT_BE_SHOWN = [
	"\u0000",
	"\u0007",
	"\t",
	"\n",
	"\u001b",
	"\u001f",
	"\u007f",
	"\u0085",
	"\u009f",
	"\u2028",
	"\u2029",
	"\ud800",
	"\udfff",
];

test("a character of the name that cannot be shown is left out, one by one", async (context) => {
	const name = `a${CANNOT_BE_SHOWN.join("b")}c`;

	const { run, written } = await titleOn(
		context,
		sessionReply({ state: "live", name }),
	);

	const title = `44 a${"b".repeat(CANNOT_BE_SHOWN.length - 1)}c`;
	assert.deepEqual(run, printed(`Tab title set: ${title}`));
	assert.deepEqual(written, titleBytes(title));
});

const NO_NAME_LEFT: ReadonlyArray<readonly [string, string]> = [
	["empty", ""],
	["of white space alone", "   "],
	["of characters that cannot be shown alone", "\u001b\u0007\n"],
];

for (const [what, name] of NO_NAME_LEFT) {
	test(`a name ${what} reads as no name: session 44`, async (context) => {
		const { run } = await titleOn(
			context,
			sessionReply({ state: "live", name }),
		);

		assert.deepEqual(run, printed("Tab title set: session 44"));
	});
}

const LENGTHS: ReadonlyArray<readonly [string, string, string]> = [
	["of 60 characters is whole", "a".repeat(57), `44 ${"a".repeat(57)}`],
	["of 61 characters is cut to 60", "a".repeat(58), `44 ${"a".repeat(57)}`],
	[
		"of 60 characters as Python counts them, some outside the first plane, is whole",
		"😀".repeat(57),
		`44 ${"😀".repeat(57)}`,
	],
	[
		"cut where a character that cannot be shown was left out, counts what is left",
		`${"a".repeat(57)}\u001b`,
		`44 ${"a".repeat(57)}`,
	],
];

for (const [what, name, title] of LENGTHS) {
	test(`a title ${what}`, async (context) => {
		const { run, written } = await titleOn(
			context,
			sessionReply({ state: "live", name }),
		);

		assert.deepEqual(run, printed(`Tab title set: ${title}`));
		assert.deepEqual(written, titleBytes(title));
	});
}

test("a number too long for Python's int is asked as given, and its title cut to 60", async (context) => {
	const number = `1${"0".repeat(4300)}`;
	const terminal = await StandInTerminal.open(context);
	const { standIn, repository } = await sceneAnswering(
		context,
		sessionReply({ state: "live" }),
	);

	const run = await repository.run([number], {
		ps: [claudeCodeOn(terminal.name)],
	});

	const title = `session ${number}`.slice(0, 60);
	assert.equal(standIn.calls[0]?.path, `/api/projects/AP/sessions/${number}`);
	assert.deepEqual(run, printed(`Tab title set: ${title}`));
	assert.deepEqual(await terminal.bytesWritten(), titleBytes(title));
});

// The call

test("the call: one GET of the session's address, and nothing else", async (context) => {
	const { standIn } = await titleOn(context, NAMED);

	assert.deepEqual(
		standIn.calls.map((call) => [call.method, call.path]),
		[["GET", SESSION_ADDRESS]],
	);
});

test("a proxy set in the environment is not used", async (context) => {
	const proxy = `http://127.0.0.1:${await freePort()}`;

	const { run, standIn } = await titleOn(context, NAMED, {
		extra: { HTTP_PROXY: proxy, http_proxy: proxy, ALL_PROXY: proxy },
	});

	assert.equal(standIn.calls.length, 1);
	assert.deepEqual(run, printed("Tab title set: 44 session names"));
});

// The portal not answering, or refusing: no terminal is looked for

const NOT_ANSWERED_LINE =
	"The portal did not answer: the tab's title is not set.";

// What the script prints and the calls made, once the portal answers so,
// with a terminal there to be found.
async function runAgainst(
	context: TestContext,
	reply: Reply,
): Promise<{ run: Run; standIn: StandInPortal; psCalls: number }> {
	const terminal = await StandInTerminal.open(context);
	const { standIn, repository } = await sceneAnswering(context, reply);

	const run = await repository.run(["44"], {
		ps: [claudeCodeOn(terminal.name)],
	});

	assert.deepEqual(await terminal.bytesWritten(), Buffer.alloc(0));
	return { run, standIn, psCalls: repository.psCalls().length };
}

const NOT_ANSWERED: ReadonlyArray<readonly [string, Reply]> = [
	["a status of 500", { status: 500, body: { refusal: "It broke." } }],
	["a 200 that is not JSON", { status: 200, text: "Fine" }],
	["a 200 with no session", { status: 200, body: {} }],
	[
		"a 200 whose session is not an object",
		{ status: 200, body: { session: "44" } },
	],
	[
		"a 200 with a session in no state it knows",
		sessionReply({ state: "lost" }),
	],
	["a 200 with a session with no state", sessionReply({})],
	[
		"a 200 with a name that is not text",
		sessionReply({ state: "live", name: 44 }),
	],
	["a connection closed with no answer", "break"],
	["an answer of 500 broken off midway", "break-midway"],
	["a 200 nested too deep to read", { status: 200, text: NESTED_TOO_DEEP }],
];

for (const [what, reply] of NOT_ANSWERED) {
	test(`${what}: the portal did not answer, status 0, and no terminal looked for`, async (context) => {
		const { run, standIn, psCalls } = await runAgainst(context, reply);

		assert.equal(standIn.calls.length, 1);
		assert.deepEqual(run, printed(NOT_ANSWERED_LINE));
		assert.equal(psCalls, 0);
	});
}

for (const status of [301, 302, 303, 307, 308]) {
	test(`a redirect of ${status} is not followed, and counts as the portal not answering`, async (context) => {
		const { run, standIn } = await runAgainst(context, {
			status,
			text: "Elsewhere",
			location: "/elsewhere",
		});

		assert.deepEqual(
			standIn.calls.map((call) => call.path),
			[SESSION_ADDRESS],
		);
		assert.deepEqual(run, printed(NOT_ANSWERED_LINE));
	});
}

// The 1 second limit starts before the stand-in notes the call, and a loaded
// machine runs the script late.
const LOAD_MARGIN_MS = 100;

test("no answer within the limit: the portal did not answer, once the limit is past", async (context) => {
	const started = performance.now();

	const { run } = await runAgainst(context, "never");

	assert.ok(
		performance.now() - started >= SHORT_PORTAL_TIMEOUT_MS - LOAD_MARGIN_MS,
	);
	assert.deepEqual(run, printed(NOT_ANSWERED_LINE));
});

test("an answer that trickles in past the limit: the portal did not answer", async (context) => {
	const { run } = await runAgainst(context, "trickle");

	assert.deepEqual(run, printed(NOT_ANSWERED_LINE));
});

test("no portal at the address: the portal did not answer", async (context) => {
	const repository = TabTitleRepository.make(context);
	repository.register(`http://127.0.0.1:${await freePort()}/mcp/AP`);

	const run = await repository.run(["44"], { ps: [SCRIPT] });

	assert.deepEqual(run, printed(NOT_ANSWERED_LINE));
	assert.deepEqual(repository.psCalls(), []);
});

test("a url urllib cannot read: the portal did not answer", async (context) => {
	const repository = TabTitleRepository.make(context);
	repository.register("http://a..b/mcp/AP");

	const run = await repository.run(["44"], { ps: [SCRIPT] });

	assert.deepEqual(run, printed(NOT_ANSWERED_LINE));
});

const UNKNOWN_SESSION =
	"Project AP has no session 44: the sessions are listed at /api/projects/AP/sessions.";

test("a refusal with a line in JSON: the portal refused, its line, status 0, and no terminal looked for", async (context) => {
	const { run, psCalls } = await runAgainst(context, {
		status: 404,
		body: { refusal: UNKNOWN_SESSION },
	});

	assert.deepEqual(run, printed(`The portal refused: ${UNKNOWN_SESSION}`));
	assert.equal(psCalls, 0);
});

test("a 404 that is not JSON: the portal refused, the status and the text", async (context) => {
	const { run } = await runAgainst(context, { status: 404, text: "Not Found" });

	assert.deepEqual(run, printed("The portal refused: 404 Not Found"));
});

test("a refusal's line in JSON is cut to its first 200 characters", async (context) => {
	const { run } = await runAgainst(context, {
		status: 400,
		body: { refusal: `${"a".repeat(200)}bc` },
	});

	assert.deepEqual(run, printed(`The portal refused: ${"a".repeat(200)}`));
});

test("a refusal that is not JSON is cut to 200 characters, its status counted in", async (context) => {
	const { run } = await runAgainst(context, {
		status: 400,
		text: `${"a".repeat(200)}bc`,
	});

	assert.deepEqual(run, printed(`The portal refused: 400 ${"a".repeat(196)}`));
});

test("a refusal nested too deep to read: the status and the text's start", async (context) => {
	const { run } = await runAgainst(context, {
		status: 404,
		text: NESTED_TOO_DEEP,
	});

	assert.deepEqual(run, printed(`The portal refused: 404 ${"[".repeat(196)}`));
});

test("a refusal's line breaks become spaces: it is printed on one line", async (context) => {
	const { run } = await runAgainst(context, {
		status: 404,
		body: { refusal: "First line\nsecond line\r\nthird" },
	});

	assert.deepEqual(
		run,
		printed("The portal refused: First line second line third"),
	);
});

// The terminal

// What the script prints and the processes it asked ps of, once ps answers
// so, with the stand-in terminal it names.
async function runWith(
	context: TestContext,
	ps: (terminal: string) => readonly PsAnswer[],
	kind: TerminalKind = "open",
): Promise<{ run: Run; asked: number[]; written: Buffer; device: string }> {
	const terminal = await StandInTerminal.open(context, kind);
	const { repository } = await sceneAnswering(context, NAMED);

	const run = await repository.run(["44"], { ps: ps(terminal.name) });

	const asked = repository.psCalls().map((call) => Number(call.args.at(-1)));
	const written = await terminal.bytesWritten();
	return { run, asked, written, device: terminal.device() };
}

const TITLE_SET = printed("Tab title set: 44 session names");
const NO_TERMINAL = printed("No terminal found: the tab's title is not set.");

test("the script asks ps of itself first, then of each parent, with the call the rules write", async (context) => {
	const terminal = await StandInTerminal.open(context);
	const { repository } = await sceneAnswering(context, NAMED);

	await repository.run(["44"], {
		ps: [SCRIPT, SHELL, claudeCodeOn(terminal.name)],
	});

	const calls = repository.psCalls();
	const itself = calls[0]?.caller;
	assert.deepEqual(
		calls.map((call) => call.args),
		[itself, 3001, 3000].map((process) => [
			"-o",
			"ppid=,tty=,comm=",
			"-p",
			String(process),
		]),
	);
});

test("the script's own terminal, when it has a tab's, is the one: ps is asked once", async (context) => {
	const { run, asked, written } = await runWith(context, (terminal) => [
		psProcess(3001, terminal, "python3"),
	]);

	assert.deepEqual(run, TITLE_SET);
	assert.equal(asked.length, 1);
	assert.deepEqual(written, titleBytes("44 session names"));
});

test("a tab's terminal two processes up, Claude Code's, is the one", async (context) => {
	const { run, asked, written } = await runWith(context, (terminal) => [
		SCRIPT,
		SHELL,
		claudeCodeOn(terminal),
	]);

	assert.deepEqual(run, TITLE_SET);
	assert.equal(asked.length, 3);
	assert.deepEqual(written, titleBytes("44 session names"));
});

const NOT_A_TAB = [
	"hvc0",
	"tty1",
	"console",
	"pts/",
	"pts/6a",
	"pts/-1",
	"pts/６",
	"?",
];

for (const other of NOT_A_TAB) {
	test(`a terminal ${other} is passed over, and a tab's above it is the one`, async (context) => {
		const { run, written } = await runWith(context, (terminal) => [
			SCRIPT,
			psProcess(3000, other, "bash"),
			claudeCodeOn(terminal),
		]);

		assert.deepEqual(run, TITLE_SET);
		assert.deepEqual(written, titleBytes("44 session names"));
	});
}

test("on WSL, a chain whose only terminal is the system's console, hvc0: no terminal found", async (context) => {
	const { run, asked } = await runWith(context, () => [
		SCRIPT,
		SHELL,
		psProcess(2000, "?", "claude-wrapper"),
		psProcess(1, "hvc0", "SessionLeader"),
	]);

	assert.deepEqual(run, NO_TERMINAL);
	assert.equal(asked.length, 4);
});

test("a Claude Code with no terminal, below one that has a tab's: no terminal found, and ps asked no higher", async (context) => {
	const { run, asked, written } = await runWith(context, (terminal) => [
		SCRIPT,
		psProcess(2000, "?", "claude"),
		claudeCodeOn(terminal),
	]);

	assert.deepEqual(run, NO_TERMINAL);
	assert.deepEqual(asked.slice(1), [3001]);
	assert.deepEqual(written, Buffer.alloc(0));
});

for (const name of ["claude-code", "Claude", "claudex", "node claude"]) {
	test(`a process named ${name} is not Claude Code: the script goes on up`, async (context) => {
		const { run } = await runWith(context, (terminal) => [
			SCRIPT,
			psProcess(2000, "?", name),
			claudeCodeOn(terminal),
		]);

		assert.deepEqual(run, TITLE_SET);
	});
}

for (const first of [0, 1]) {
	test(`a parent of process ${first}: ps is not asked of it, and no terminal found`, async (context) => {
		const { run, asked } = await runWith(context, (terminal) => [
			psProcess(first, "?", "bash"),
			claudeCodeOn(terminal),
		]);

		assert.deepEqual(run, NO_TERMINAL);
		assert.equal(asked.length, 1);
	});
}

// Processes with no terminal, each the parent of the one before.
function processesWithNoTerminal(count: number): PsAnswer[] {
	return Array.from({ length: count }, (_, at) =>
		psProcess(5000 + at, "?", "bash"),
	);
}

test("a tab's terminal on the 20th process is found", async (context) => {
	const { run, asked } = await runWith(context, (terminal) => [
		...processesWithNoTerminal(19),
		claudeCodeOn(terminal),
	]);

	assert.deepEqual(run, TITLE_SET);
	assert.equal(asked.length, 20);
});

test("a tab's terminal on the 21st process is not: ps is asked of 20 processes at most", async (context) => {
	const { run, asked, written } = await runWith(context, (terminal) => [
		...processesWithNoTerminal(20),
		claudeCodeOn(terminal),
	]);

	assert.deepEqual(run, NO_TERMINAL);
	assert.equal(asked.length, 20);
	assert.deepEqual(written, Buffer.alloc(0));
});

const PS_FAILING: ReadonlyArray<readonly [string, PsAnswer]> = [
	["fails", "fails"],
	["writes nothing", { writes: "" }],
	["writes a line that does not fit", { writes: "not a process\n" }],
	[
		"writes a word where the parent's number stands",
		{ writes: "   abc pts/1    bash\n" },
	],
	[
		"writes two processes",
		{ writes: `${"   3000 ?        bash\n".repeat(2)}` },
	],
];

for (const [what, answer] of PS_FAILING) {
	test(`ps that ${what} midway: no terminal found, and ps asked no further`, async (context) => {
		const { run, asked } = await runWith(context, (terminal) => [
			SCRIPT,
			answer,
			claudeCodeOn(terminal),
		]);

		assert.deepEqual(run, NO_TERMINAL);
		assert.equal(asked.length, 2);
	});
}

test("ps that takes longer than its limit: no terminal found, once the limit is past", async (context) => {
	const started = performance.now();

	const { run, asked } = await runWith(context, (terminal) => [
		SCRIPT,
		"hangs",
		claudeCodeOn(terminal),
	]);

	assert.ok(performance.now() - started >= SHORT_PS_TIMEOUT_MS);
	assert.deepEqual(run, NO_TERMINAL);
	assert.equal(asked.length, 2);
});

test("no ps on the way: no terminal found", async (context) => {
	const { repository } = await sceneAnswering(context, NAMED);
	repository.removePs();

	const run = await repository.run(["44"]);

	assert.deepEqual(run, NO_TERMINAL);
});

// The device

function couldNotBeWritten(device: string): Run {
	return printed(
		`The terminal ${device} could not be written: the tab's title is not set.`,
	);
}

test("a device that is not there could not be written", async (context) => {
	const { repository } = await sceneAnswering(context, NAMED);

	const run = await repository.run(["44"], {
		ps: [claudeCodeOn("pts/999999")],
	});

	assert.deepEqual(run, couldNotBeWritten("/dev/pts/999999"));
});

test("a device with no permission to open it could not be written", async (context) => {
	const { run, device, written } = await runWith(
		context,
		(terminal) => [claudeCodeOn(terminal)],
		"locked",
	);

	assert.deepEqual(run, couldNotBeWritten(device));
	assert.deepEqual(written, Buffer.alloc(0));
});

test("a device too full to take the title without a wait could not be written, and the script did not wait", async (context) => {
	const { run, device, written } = await runWith(
		context,
		(terminal) => [claudeCodeOn(terminal)],
		"full",
	);

	assert.deepEqual(run, couldNotBeWritten(device));
	assert.equal(written.includes(titleBytes("44 session names")), false);
});

// A title written in part

// What the script prints and what the terminal was written, once the write
// of the title takes only its first bytes.
async function writtenInPart(
	context: TestContext,
	firstBytes: number,
): Promise<{ run: Run; written: Buffer; device: string }> {
	const terminal = await StandInTerminal.open(context);
	const { repository } = await sceneAnswering(context, NAMED);

	const run = await repository.runWritingInPart(firstBytes, ["44"], {
		ps: [claudeCodeOn(terminal.name)],
	});

	const written = await terminal.bytesWritten();
	return { run, written, device: terminal.device() };
}

const BEL = Buffer.from("\u0007");
const WHOLE_TITLE = titleBytes("44 session names");

for (const firstBytes of [1, 10, WHOLE_TITLE.length - 1]) {
	test(`a title written in part, ${firstBytes} of its bytes: could not be written, and the BEL alone ends it`, async (context) => {
		const { run, written, device } = await writtenInPart(context, firstBytes);

		assert.deepEqual(run, couldNotBeWritten(device));
		assert.deepEqual(
			written,
			Buffer.concat([WHOLE_TITLE.subarray(0, firstBytes), BEL]),
		);
	});
}

test("a title of which nothing was written: could not be written, and no BEL", async (context) => {
	const { run, written, device } = await writtenInPart(context, 0);

	assert.deepEqual(run, couldNotBeWritten(device));
	assert.deepEqual(written, Buffer.alloc(0));
});

// The variables that shorten the waits, for the tests

for (const variable of [
	"TAB_TITLE_PORTAL_TIMEOUT_SECONDS",
	"TAB_TITLE_PS_TIMEOUT_SECONDS",
]) {
	test(`${variable} of 1e300 is held to the most, and the title is set`, async (context) => {
		const { run } = await titleOn(context, NAMED, {
			extra: { [variable]: "1e300" },
		});

		assert.deepEqual(run, printed("Tab title set: 44 session names"));
	});
}

const NOT_SECONDS_ABOVE_ZERO = ["0", "-1", "abc", "nan"];

// Long past the short waits, and short against the real ones.
const WATCHED_MS = 2500;
const DEFAULT_PS_TIMEOUT_MS = 2000;

describe("a value of the waits' variables that is not a number of seconds above 0 is ignored", {
	concurrency: true,
}, () => {
	for (const value of NOT_SECONDS_ABOVE_ZERO) {
		test(`TAB_TITLE_PORTAL_TIMEOUT_SECONDS of ${value}: the limit of 3 seconds holds`, async (context) => {
			const { repository } = await sceneAnswering(context, "never");

			const run = await repository.run(["44"], {
				ps: [SCRIPT],
				extra: { TAB_TITLE_PORTAL_TIMEOUT_SECONDS: value },
				longestMs: WATCHED_MS,
			});

			assert.deepEqual(run, { code: null, stdout: "", stderr: "" });
		});

		test(`TAB_TITLE_PS_TIMEOUT_SECONDS of ${value}: the limit of 2 seconds holds`, async (context) => {
			const { repository } = await sceneAnswering(context, NAMED);
			const started = performance.now();

			const run = await repository.run(["44"], {
				ps: ["hangs"],
				extra: { TAB_TITLE_PS_TIMEOUT_SECONDS: value },
			});

			assert.ok(performance.now() - started >= DEFAULT_PS_TIMEOUT_MS);
			assert.deepEqual(run, NO_TERMINAL);
		});
	}
});
