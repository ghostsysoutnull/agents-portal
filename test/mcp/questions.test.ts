import assert from "node:assert/strict";
import { type TestContext, test } from "node:test";
import { QuestionPortal } from "../api/question-portal.ts";
import { McpClient } from "./mcp-client.ts";

const CAME_BACK = "This session was taken for dead and is live again.";

const asking = { session: 1, text: "Which?", options: ["A", "B"] };

const RECORDED =
	"Recorded question 1. Start the waiting command, then write the question in full at the terminal as the last message of your turn: the human reads it there.";

// Connected, with Telegram on for AP.
async function connected(context: TestContext): Promise<QuestionPortal> {
	const scene = await QuestionPortal.start(context);
	scene.connect();
	return scene;
}

// Connected, with question 1 asked by session 1.
async function withQuestionAsked(
	context: TestContext,
): Promise<QuestionPortal> {
	const scene = await connected(context);
	await scene.ask(asking);
	return scene;
}

function client(scene: QuestionPortal): McpClient {
	return new McpClient(scene.portal);
}

function answerOne(scene: QuestionPortal, given = "B") {
	return client(scene).call("answered", {
		session: 1,
		question: 1,
		answer: given,
	});
}

// ask

test("ask's description says the question is recorded, reaches Telegram while it is on, and is written in full at the terminal, last", async (context) => {
	const scene = await connected(context);

	const ask = await askAsListed(scene);

	assert.equal(
		ask.description,
		"Give the portal a copy of a question for the human: it is recorded, and it reaches the human on Telegram while Telegram is on, with a button for each option line of its text. The human reads the question at the terminal: write it there in full too, with all its parts and options, as the last message of your turn.",
	);
	assert.equal(ask.description.includes("you have just written"), false);
});

test("ask's text field is the question as written at the terminal", async (context) => {
	const scene = await connected(context);

	const ask = await askAsListed(scene);

	assert.equal(
		ask.inputSchema.properties.text?.description,
		"The question, as you write it at the terminal",
	);
});

test("ask's options field says to pass options only when they are not lines of the text", async (context) => {
	const scene = await connected(context);

	const ask = await askAsListed(scene);

	assert.equal(
		ask.inputSchema.properties.options?.description,
		'Its option labels, such as "Yes" and "No", only when its options are not lines of the text that start with a capital letter and a full stop',
	);
});

type ListedTool = {
	readonly name: string;
	readonly description: string;
	readonly inputSchema: {
		readonly properties: Record<string, { readonly description: string }>;
	};
};

// The ask tool as tools/list gives it to an agent.
async function askAsListed(scene: QuestionPortal): Promise<ListedTool> {
	const answer = await client(scene).send({ method: "tools/list" });
	const tools: ListedTool[] = answer.body.result.tools;
	const ask = tools.find((tool) => tool.name === "ask");
	assert.ok(ask !== undefined);
	return ask;
}

test("ask records the question, answers with its number and says to write the question last", async (context) => {
	const scene = await connected(context);

	const answer = await client(scene).call("ask", asking);

	assert.deepEqual(answer, { text: RECORDED, isError: false });
});

test("ask with the switch off records the question and says so as with it on", async (context) => {
	const scene = await connected(context);
	scene.turnTelegram(false);

	const answer = await client(scene).call("ask", asking);

	assert.deepEqual(answer, { text: RECORDED, isError: false });
});

test("ask with no connection records the question and says so as when connected", async (context) => {
	const scene = await QuestionPortal.start(context);

	const answer = await client(scene).call("ask", {
		session: 1,
		text: "Which?",
	});

	assert.deepEqual(answer, { text: RECORDED, isError: false });
});

test("ask of a session that came back starts with the came-back line", async (context) => {
	const scene = await connected(context);
	scene.atMinute(40);

	const answer = await client(scene).call("ask", asking);

	assert.equal(answer.text, `${CAME_BACK}\n${RECORDED}`);
});

test("ask refused is the address's line", async (context) => {
	const scene = await connected(context);

	const answer = await client(scene).call("ask", { session: 1, text: " " });

	assert.deepEqual(answer, {
		text: "The question's text is empty: write the question.",
		isError: true,
	});
});

// answered

test("answered records the answer", async (context) => {
	const scene = await withQuestionAsked(context);

	const answer = await answerOne(scene);

	assert.deepEqual(answer, {
		text: "Recorded the answer to question 1.",
		isError: false,
	});
});

test("answered after its session's claim records the answer", async (context) => {
	const scene = await withQuestionAsked(context);
	await scene.portal.post("/projects/AP/items/AP-1/claim", { session: 1 });

	const answer = await answerOne(scene);

	assert.deepEqual(answer, {
		text: "Recorded the answer to question 1.",
		isError: false,
	});
});

test("answered after a turn off records the answer", async (context) => {
	const scene = await withQuestionAsked(context);
	scene.turnTelegram(false);

	const answer = await answerOne(scene);

	assert.deepEqual(answer, {
		text: "Recorded the answer to question 1.",
		isError: false,
	});
});

test("answered after an answer on Telegram tells the answer that holds, whole and as given", async (context) => {
	const scene = await withQuestionAsked(context);
	scene.answerOnTelegram(1, "A, and\n  quickly. ");

	const answer = await answerOne(scene);

	assert.deepEqual(answer, {
		text: "Question 1 was answered on Telegram already. Tell the human, and ask again if the two differ. The answer that holds:\nA, and\n  quickly. ",
		isError: false,
	});
});

test("answered after an answer on the page says it was given there, and the answer that holds", async (context) => {
	const scene = await withQuestionAsked(context);
	await scene.answerOnPage(1, { answer: "1A, 2B" });

	const answer = await answerOne(scene);

	assert.deepEqual(answer, {
		text: "Question 1 was answered on the page already. Tell the human, and ask again if the two differ. The answer that holds:\n1A, 2B",
		isError: false,
	});
});

test("answered after an answer at the terminal says it was given there", async (context) => {
	const scene = await withQuestionAsked(context);
	await answerOne(scene, "A");

	const answer = await answerOne(scene, "B");

	assert.equal(
		answer.text,
		"Question 1 was answered at the terminal already. Tell the human, and ask again if the two differ. The answer that holds:\nA",
	);
});

test("answered to a question closed when its session asked again says why", async (context) => {
	const scene = await withQuestionAsked(context);
	await scene.ask(asking);

	const answer = await answerOne(scene);

	assert.deepEqual(answer, {
		text: "Question 1 was closed when session 1 asked again.",
		isError: false,
	});
});

test("answered of a session found dead that came back starts with the came-back line, then says why it was closed", async (context) => {
	const scene = await withQuestionAsked(context);
	scene.atMinute(40);

	const answer = await answerOne(scene);

	assert.equal(
		answer.text,
		`${CAME_BACK}\nQuestion 1 was closed when session 1 was found dead.`,
	);
});

test("answered with question 0 is refused by its schema and records nothing", async (context) => {
	const scene = await withQuestionAsked(context);
	const before = await scene.events();

	const answer = await client(scene).call("answered", {
		session: 1,
		question: 0,
		answer: "B",
	});

	assert.equal(answer.isError, true);
	assert.deepEqual(await scene.events(), before);
});

test("answered refused is the address's line", async (context) => {
	const scene = await withQuestionAsked(context);

	const answer = await client(scene).call("answered", {
		session: 2,
		question: 1,
		answer: "B",
	});

	assert.deepEqual(answer, {
		text: "Question 1 was asked by session 1: only session 1 gives its answer.",
		isError: true,
	});
});
