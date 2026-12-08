import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { describe, type TestContext, test } from "node:test";
import type { Run } from "./repositories.ts";
import { freePort } from "./served-portal.ts";
import {
	type Answering,
	type Reply,
	StandInPortal,
} from "./stand-in-portal.ts";
import {
	inTurn,
	SHORT_RETRY_MS,
	SHORT_TIMEOUT_MS,
	WaitScriptRepository,
} from "./wait-script.ts";

const TEXT = "Which of the two do I build first?";

const ASKED = {
	number: 4,
	session: 21,
	text: TEXT,
	options: ["A", "B"],
	askedAt: "2026-12-06T12:00:00Z",
};

const OPEN: Reply = {
	status: 200,
	body: { question: { ...ASKED, state: "open" } },
};

function answeredReply(answer: string, where = "telegram"): Reply {
	const question = {
		...ASKED,
		state: "answered",
		answer,
		where,
		answeredAt: "2026-12-06T12:05:00Z",
	};
	return { status: 200, body: { question } };
}

function closedReply(closedBecause: string, text = TEXT): Reply {
	const question = {
		...ASKED,
		text,
		state: "closed",
		closedBecause,
		closedAt: "2026-12-06T12:05:00Z",
	};
	return { status: 200, body: { question } };
}

const ANSWERED_B = answeredReply("B");

const WAITING_ADDRESS = "/api/projects/AP/questions/4/wait";

// The 1 second limit starts before the stand-in notes a call, and a loaded
// machine notes it late.
const LOAD_MARGIN_MS = 100;

// Long past the short waits, and short against the real ones.
const WATCHED_MS = 2500;
const ANSWERED_B_LINES = `Question 4, "${TEXT}", was answered on Telegram:\nB\n`;

type Scene = {
	readonly standIn: StandInPortal;
	readonly repository: WaitScriptRepository;
};

// A stand-in portal that answers as the test says, and a repository
// registered with it. Both are gone after the test.
async function sceneAnswering(
	context: TestContext,
	answering: Answering,
): Promise<Scene> {
	const standIn = await StandInPortal.start(answering);
	context.after(() => standIn.stop());
	const repository = WaitScriptRepository.make(context);
	repository.register(standIn.mcpUrl());
	return { standIn, repository };
}

// What the script prints and ends with, once the stand-in answers so.
async function runAgainst(
	context: TestContext,
	...replies: Reply[]
): Promise<{ run: Run; standIn: StandInPortal }> {
	const { standIn, repository } = await sceneAnswering(
		context,
		inTurn(...replies),
	);
	const run = await repository.run(["4"]);
	return { run, standIn };
}

// The argument

const BAD_ARGUMENTS: ReadonlyArray<readonly [string, string[]]> = [
	["0", ["0"]],
	["01", ["01"]],
	["-1", ["-1"]],
	["+1", ["+1"]],
	["a space before 1", [" 1"]],
	["1 with a line break", ["1\n"]],
	["a full-width 1", ["１"]],
	["abc", ["abc"]],
	["no argument", []],
	["two arguments", ["4", "5"]],
];

for (const [what, args] of BAD_ARGUMENTS) {
	test(`the script given ${what} says what it takes, ends with status 2 and asks nothing`, async (context) => {
		const { standIn, repository } = await sceneAnswering(
			context,
			inTurn(ANSWERED_B),
		);

		const run = await repository.run(args);

		assert.deepEqual(run, {
			code: 2,
			stdout: "",
			stderr:
				"Give the question's number, a whole number from 1, and nothing else.\n",
		});
		assert.deepEqual(standIn.calls, []);
	});
}

// .mcp.json

const NO_REGISTRATION_LINE =
	".mcp.json at the top of the repository has no url of the server agents-portal that ends in /mcp/{project}.\n";

const BAD_REGISTRATIONS: ReadonlyArray<
	readonly [
		string,
		(repository: WaitScriptRepository, standIn: StandInPortal) => void,
	]
> = [
	["missing", () => {}],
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
	test(`.mcp.json ${what}: the script says so, ends with status 1 and asks nothing`, async (context) => {
		const standIn = await StandInPortal.start(inTurn(ANSWERED_B));
		context.after(() => standIn.stop());
		const repository = WaitScriptRepository.make(context);
		lay(repository, standIn);

		const run = await repository.run(["4"]);

		assert.deepEqual(run, {
			code: 1,
			stdout: "",
			stderr: NO_REGISTRATION_LINE,
		});
		assert.deepEqual(standIn.calls, []);
	});
}

// The question answered or closed

test("answered on Telegram: the line and the answer, and status 0", async (context) => {
	const { run } = await runAgainst(context, ANSWERED_B);

	assert.deepEqual(run, { code: 0, stdout: ANSWERED_B_LINES, stderr: "" });
});

test("answered at the terminal: its line, and the answer of several lines whole", async (context) => {
	const { run } = await runAgainst(
		context,
		answeredReply("1a 2b\n\n  and Z ", "terminal"),
	);

	assert.deepEqual(run, {
		code: 0,
		stdout: `Question 4, "${TEXT}", was answered at the terminal:\n1a 2b\n\n  and Z \n`,
		stderr: "",
	});
});

test("answered on the page: its line and the answer, and status 0", async (context) => {
	const { run } = await runAgainst(context, answeredReply("1A, 2B", "page"));

	assert.deepEqual(run, {
		code: 0,
		stdout: `Question 4, "${TEXT}", was answered on the page:\n1A, 2B\n`,
		stderr: "",
	});
});

test("answered at a place the script does not know: the place's word, and the answer at once", async (context) => {
	const { run, standIn } = await runAgainst(
		context,
		answeredReply("B", "pigeon"),
		ANSWERED_B,
	);

	assert.equal(standIn.calls.length, 1);
	assert.deepEqual(run, {
		code: 0,
		stdout: `Question 4, "${TEXT}", was answered pigeon:\nB\n`,
		stderr: "",
	});
});

const CLOSINGS: ReadonlyArray<readonly [string, string]> = [
	["asked-again", "session 21 asked again"],
	["handed-off", "session 21 handed off"],
	["found-dead", "session 21 was found dead"],
];

for (const [closedBecause, when] of CLOSINGS) {
	test(`closed as ${closedBecause}: one line that says why, and status 0`, async (context) => {
		const { run } = await runAgainst(context, closedReply(closedBecause));

		assert.deepEqual(run, {
			code: 0,
			stdout: `Question 4, "${TEXT}", was closed when ${when}.\n`,
			stderr: "",
		});
	});
}

// The first words

const FIRST_WORDS: ReadonlyArray<readonly [string, string, string]> = [
	["a first line of 60 characters", "a".repeat(60), "a".repeat(60)],
	[
		"a first line longer than 60 characters",
		`${"a".repeat(60)}bc`,
		`${"a".repeat(60)}…`,
	],
	["a text of several lines", "First line\nSecond line", "First line"],
	["a first line that is empty", "\n  \nThe question\nMore", "The question"],
	["a line end of \\r\\n", "The question\r\nMore", "The question"],
];

for (const [what, text, words] of FIRST_WORDS) {
	test(`the words in quotes, for ${what}`, async (context) => {
		const { run } = await runAgainst(context, closedReply("asked-again", text));

		assert.equal(
			run.stdout,
			`Question 4, "${words}", was closed when session 21 asked again.\n`,
		);
	});
}

// Asking again

test("open, then answered: two calls, then the lines", async (context) => {
	const { run, standIn } = await runAgainst(context, OPEN, ANSWERED_B);

	assert.equal(standIn.calls.length, 2);
	assert.deepEqual(run, { code: 0, stdout: ANSWERED_B_LINES, stderr: "" });
});

test("the portal not reached, then reached: a wait of the retry, then the lines", async (context) => {
	const { run, standIn } = await runAgainst(context, "break", ANSWERED_B);

	const [first, second] = standIn.calls;
	assert.ok((second?.at ?? 0) - (first?.at ?? 0) >= SHORT_RETRY_MS);
	assert.deepEqual(run, { code: 0, stdout: ANSWERED_B_LINES, stderr: "" });
});

const NOT_REACHED: ReadonlyArray<readonly [string, Reply]> = [
	["a status of 500", { status: 500, body: { refusal: "It broke." } }],
	["a 200 that is not JSON", { status: 200, text: "Fine" }],
	["a 200 with no question", { status: 200, body: {} }],
	[
		"a 200 with a question in no state it knows",
		{ status: 200, body: { question: { ...ASKED, state: "lost" } } },
	],
	[
		"a 200 with an answered question that has no text",
		withoutField(answeredReply("B"), "text"),
	],
	[
		"a 200 with a closed question that has no session",
		withoutField(closedReply("asked-again"), "session"),
	],
	[
		"a 200 with a question closed for a reason it does not know",
		closedReply("went-on"),
	],
	[
		"a 200 with a question closed as switched-off, a reason no more",
		closedReply("switched-off"),
	],
];

// The reply with a field of its question left out.
function withoutField(reply: Reply, field: string): Reply {
	if (typeof reply === "string" || !("body" in reply)) {
		return reply;
	}
	const { question } = reply.body as { question: Record<string, unknown> };
	const { [field]: _left, ...kept } = question;
	return { status: reply.status, body: { question: kept } };
}

const ELSEWHERE = "/elsewhere";

for (const status of [301, 302, 303, 307, 308]) {
	test(`a redirect of ${status} is not followed, and counts as the portal not reached`, async (context) => {
		const waits = inTurn(
			{ status, text: "Elsewhere", location: ELSEWHERE },
			ANSWERED_B,
		);
		const elsewhere = answeredReply("Not this one");
		const { standIn, repository } = await sceneAnswering(context, (call) =>
			call.path === ELSEWHERE ? elsewhere : waits(call),
		);

		const run = await repository.run(["4"]);

		assert.deepEqual(
			standIn.calls.map((call) => call.path),
			[WAITING_ADDRESS, WAITING_ADDRESS],
		);
		assert.deepEqual(run, { code: 0, stdout: ANSWERED_B_LINES, stderr: "" });
	});
}

for (const [what, reply] of NOT_REACHED) {
	test(`${what} counts as the portal not reached: it asks again, then the lines`, async (context) => {
		const { run, standIn } = await runAgainst(context, reply, ANSWERED_B);

		assert.equal(standIn.calls.length, 2);
		assert.deepEqual(run, { code: 0, stdout: ANSWERED_B_LINES, stderr: "" });
	});
}

test("a call that runs past the timeout counts as the portal not reached", async (context) => {
	const { run, standIn } = await runAgainst(context, "never", ANSWERED_B);

	const [first, second] = standIn.calls;
	assert.ok(second !== undefined && first !== undefined);
	assert.ok(second.at - first.at >= SHORT_TIMEOUT_MS - LOAD_MARGIN_MS);
	assert.deepEqual(run, { code: 0, stdout: ANSWERED_B_LINES, stderr: "" });
});

test("nothing is printed while it waits: its output holds only the last lines", async (context) => {
	const { run, standIn } = await runAgainst(
		context,
		OPEN,
		"break",
		{ status: 500, text: "Down" },
		OPEN,
		ANSWERED_B,
	);

	assert.equal(standIn.calls.length, 5);
	assert.deepEqual(run, { code: 0, stdout: ANSWERED_B_LINES, stderr: "" });
});

// A refusal

test("a refusal with a line in JSON: the portal refused, its line, and status 1", async (context) => {
	const refusal =
		"Project AP has no question 4: the questions are listed at /api/projects/AP/questions.";

	const { run, standIn } = await runAgainst(context, {
		status: 404,
		body: { refusal },
	});

	assert.equal(standIn.calls.length, 1);
	assert.deepEqual(run, {
		code: 1,
		stdout: "",
		stderr: `The portal refused: ${refusal}\n`,
	});
});

test("a 404 that is not JSON: the portal refused, the status and the text, and status 1", async (context) => {
	const { run } = await runAgainst(context, { status: 404, text: "Not Found" });

	assert.deepEqual(run, {
		code: 1,
		stdout: "",
		stderr: "The portal refused: 404 Not Found\n",
	});
});

test("a refusal's text that is not JSON is cut to its first 200 characters", async (context) => {
	const { run } = await runAgainst(context, {
		status: 400,
		text: `${"a".repeat(200)}bc`,
	});

	assert.equal(run.stderr, `The portal refused: 400 ${"a".repeat(200)}\n`);
});

// The call

test("the call: POST to the waiting address, with the body {} in JSON", async (context) => {
	const { standIn } = await runAgainst(context, ANSWERED_B);

	const [call] = standIn.calls;
	assert.equal(call?.method, "POST");
	assert.equal(call?.path, WAITING_ADDRESS);
	assert.deepEqual(call?.body, {});
	assert.equal(call?.headers["content-type"], "application/json");
});

test("a proxy set in the environment is not used", async (context) => {
	const { standIn, repository } = await sceneAnswering(
		context,
		inTurn(ANSWERED_B),
	);
	const proxy = `http://127.0.0.1:${await freePort()}`;

	const run = await repository.run(["4"], {
		extra: { HTTP_PROXY: proxy, http_proxy: proxy, ALL_PROXY: proxy },
	});

	assert.equal(standIn.calls.length, 1);
	assert.deepEqual(run, { code: 0, stdout: ANSWERED_B_LINES, stderr: "" });
});

test("a number too long for Python's int is asked as given, and the portal's refusal printed", async (context) => {
	const number = `1${"0".repeat(4300)}`;
	const refusal = `Project AP has no question ${number}: the questions are listed at /api/projects/AP/questions.`;
	const { standIn, repository } = await sceneAnswering(
		context,
		inTurn({ status: 404, body: { refusal } }),
	);

	const run = await repository.run([number]);

	assert.equal(
		standIn.calls[0]?.path,
		`/api/projects/AP/questions/${number}/wait`,
	);
	assert.deepEqual(run, {
		code: 1,
		stdout: "",
		stderr: `The portal refused: ${refusal}\n`,
	});
});

for (const url of ["http://a..b/mcp/AP", "no-scheme/mcp/AP"]) {
	test(`a url urllib cannot read, ${url}, counts as the portal not reached, with nothing printed`, async (context) => {
		const repository = WaitScriptRepository.make(context);
		repository.register(url);

		const run = await repository.run(["4"], { longestMs: WATCHED_MS });

		assert.deepEqual(run, { code: null, stdout: "", stderr: "" });
	});
}

test("the answer and a refusal are written in UTF-8, whatever Python's own encoding is", async (context) => {
	const ascii = { extra: { PYTHONIOENCODING: "ascii" } };
	const answered = await sceneAnswering(
		context,
		inTurn(answeredReply("Café ✓")),
	);
	const refused = await sceneAnswering(
		context,
		inTurn({ status: 404, body: { refusal: "Ça … ✓" } }),
	);

	const answeredRun = await answered.repository.run(["4"], ascii);
	const refusedRun = await refused.repository.run(["4"], ascii);

	assert.equal(
		answeredRun.stdout,
		`Question 4, "${TEXT}", was answered on Telegram:\nCafé ✓\n`,
	);
	assert.equal(refusedRun.stderr, "The portal refused: Ça … ✓\n");
});

test("Ctrl-C ends it with nothing printed", async (context) => {
	const interrupt = new AbortController();
	const { standIn, repository } = await sceneAnswering(context, () => {
		interrupt.abort();
		return "never";
	});

	const run = await repository.run(["4"], { interrupt: interrupt.signal });

	assert.equal(standIn.calls.length, 1);
	assert.deepEqual(run, { code: null, stdout: "", stderr: "" });
});

// The variables that shorten the waits, for the tests

const NOT_SECONDS_ABOVE_ZERO = ["0", "-1", "abc", "nan"];

describe("a value of the waits' variables that is not a number of seconds above 0 is ignored", {
	concurrency: true,
}, () => {
	for (const value of NOT_SECONDS_ABOVE_ZERO) {
		test(`WAIT_SCRIPT_RETRY_SECONDS of ${value}: the retry of 5 seconds holds`, async (context) => {
			const { standIn, repository } = await sceneAnswering(
				context,
				inTurn("break", ANSWERED_B),
			);

			const run = await repository.run(["4"], {
				extra: { WAIT_SCRIPT_RETRY_SECONDS: value },
				longestMs: WATCHED_MS,
			});

			assert.equal(standIn.calls.length, 1);
			assert.deepEqual(run, { code: null, stdout: "", stderr: "" });
		});

		test(`WAIT_SCRIPT_TIMEOUT_SECONDS of ${value}: the timeout of 25 minutes holds`, async (context) => {
			const { standIn, repository } = await sceneAnswering(
				context,
				inTurn("never", ANSWERED_B),
			);

			const run = await repository.run(["4"], {
				extra: { WAIT_SCRIPT_TIMEOUT_SECONDS: value },
				longestMs: WATCHED_MS,
			});

			assert.equal(standIn.calls.length, 1);
			assert.deepEqual(run, { code: null, stdout: "", stderr: "" });
		});
	}
});
