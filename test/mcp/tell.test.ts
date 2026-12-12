import assert from "node:assert/strict";
import { type TestContext, test } from "node:test";
import { QuestionPortal } from "../api/question-portal.ts";
import { McpClient } from "./mcp-client.ts";

const CAME_BACK = "This session was taken for dead and is live again.";

const telling = { session: 1, text: "The page is ready." };

// Connected, with Telegram on for AP.
async function connected(context: TestContext): Promise<QuestionPortal> {
	const scene = await QuestionPortal.start(context);
	scene.connect();
	return scene;
}

function client(scene: QuestionPortal): McpClient {
	return new McpClient(scene.portal);
}

type ListedTool = {
	readonly name: string;
	readonly description: string;
	readonly inputSchema: { readonly required: readonly string[] };
};

test("tell's description says it needs no answer, where it goes, and to write it at the terminal too", async (context) => {
	const scene = await connected(context);

	const answer = await client(scene).send({ method: "tools/list" });

	const tools: ListedTool[] = answer.body.result.tools;
	const tell = tools.find((tool) => tool.name === "tell");
	assert.equal(
		tell?.description,
		"Tell the human something that needs no answer: it is recorded, shown on the pages, and reaches the human on Telegram while Telegram is on. Write it at the terminal too.",
	);
	assert.deepEqual(tell?.inputSchema.required, ["session", "text"]);
});

test("tell records the message and answers with its number", async (context) => {
	const scene = await connected(context);
	await client(scene).call("tell", telling);

	const answer = await client(scene).call("tell", telling);

	assert.deepEqual(answer, { text: "Recorded message 2.", isError: false });
});

test("tell with the switch off answers as with it on", async (context) => {
	const scene = await connected(context);
	scene.turnTelegram(false);

	const answer = await client(scene).call("tell", telling);

	assert.deepEqual(answer, { text: "Recorded message 1.", isError: false });
});

test("tell of a session that came back starts with the came-back line", async (context) => {
	const scene = await connected(context);
	scene.atMinute(40);

	const answer = await client(scene).call("tell", telling);

	assert.equal(answer.text, `${CAME_BACK}\nRecorded message 1.`);
});

test("tell refused is the address's line", async (context) => {
	const scene = await connected(context);

	const answer = await client(scene).call("tell", { session: 1, text: " " });

	assert.deepEqual(answer, {
		text: "The message's text is empty: write the message.",
		isError: true,
	});
});
