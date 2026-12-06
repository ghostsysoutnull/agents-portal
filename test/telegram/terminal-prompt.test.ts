import assert from "node:assert/strict";
import { PassThrough } from "node:stream";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import {
	type PromptInput,
	TerminalPrompt,
} from "../../src/telegram/terminal-prompt.ts";

// An input that says whether it is a terminal, as process.stdin does.
function inputThatIs(isTTY: boolean): PassThrough & PromptInput {
	return Object.assign(new PassThrough(), { isTTY });
}

test("at a terminal, a line typed before the question is shown is dropped", async () => {
	const input = inputThatIs(true);
	const prompt = new TerminalPrompt(input, new PassThrough());
	input.write("typed ahead\r");
	await setImmediate();

	const answer = prompt.ask("Is this you? [y/N] ");
	input.write("y\r");

	assert.equal(await answer, "y");
	prompt.close();
});

test("piped input keeps its lines for the questions in their order", async () => {
	const input = inputThatIs(false);
	const prompt = new TerminalPrompt(input, new PassThrough());
	input.end("the key\ny\n");
	await setImmediate();

	const key = await prompt.askHidden("The bot's key: ");
	const answer = await prompt.ask("Is this you? [y/N] ");

	assert.deepEqual([key, answer], ["the key", "y"]);
	prompt.close();
});

test("a question after the input ended is answered with nothing", async () => {
	const input = inputThatIs(false);
	const prompt = new TerminalPrompt(input, new PassThrough());
	input.end();
	await setImmediate();

	assert.equal(await prompt.ask("Replace it? [y/N] "), undefined);
	prompt.close();
});
