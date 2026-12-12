import assert from "node:assert/strict";
import { test } from "node:test";
import { ADDRESS_LINES } from "../../src/api/address-lines.ts";
import { assembleSamplePortal } from "../../src/main.ts";
import { answerPart } from "../../src/pages/answer-part.ts";
import { portalWithTwoSessions } from "../api/portal.ts";
import { buttonsOf, foldOf, rowOf, tipOf, unescaped } from "./address-rows.ts";

const CLAIM = "/api/projects/{project}/items/{item}/claim";

// The page of pages and API of a portal that runs the scenario, its links
// opening the answers of AP.
async function pageWithAnswers(): Promise<string> {
	const portal = await portalWithTwoSessions({
		makeSamplePortal: assembleSamplePortal,
	});
	return (await portal.getPage("/api?project=AP")).text;
}

// The box of the answer, as the browser shows its text.
function answerOf(fold: string): string {
	const answer = /<pre class="request answer">([\s\S]*?)<\/pre>/.exec(
		fold,
	)?.[1];
	assert.ok(answer, "the fold has an answer");
	return unescaped(answer.replace(/<\/?span[^>]*>/g, ""));
}

function requestOf(fold: string): string {
	const request = /<pre class="request">([\s\S]*?)<\/pre>/.exec(fold)?.[1];
	assert.ok(request, "the fold has a request");
	return request;
}

test("an address that takes nothing and has an answer has a fold, whose tip says it takes nothing", async () => {
	const page = await pageWithAnswers();

	const fold = foldOf(rowOf(page, "GET", "/api/projects"));

	assert.equal(
		tipOf(fold),
		"Takes nothing. Click for what it takes and answers.",
	);
	assert.doesNotMatch(fold, /<table class="fields">/);
});

test("the tip of an address that takes something and has an answer ends with what it answers", async () => {
	const page = await pageWithAnswers();

	const fold = foldOf(rowOf(page, "POST", CLAIM));

	assert.equal(
		tipOf(fold),
		"Takes a body of 2 fields, 1 needed. Click for what it takes and answers.",
	);
});

test("the request keeps the address as the row writes it, with the chosen project's key, and the body that was sent", async () => {
	const page = await pageWithAnswers();

	const fold = foldOf(rowOf(page, "POST", CLAIM));

	assert.equal(
		unescaped(requestOf(fold)),
		'POST /api/projects/AP/items/{item}/claim\n{\n  "session": 1,\n  "sessionName": "text"\n}',
	);
});

test("under the request, its answer: the status on a line of its own, then the body as JSON with an indent of two spaces", async () => {
	const page = await pageWithAnswers();

	const fold = foldOf(rowOf(page, "GET", "/api/projects"));

	assert.match(
		fold,
		/<\/pre><div class="takes-label">Its answer <button type="button" class="copy"[^>]*>Copy<\/button><\/div><pre class="request answer">/,
	);
	assert.equal(
		answerOf(fold),
		'200\n{\n  "projects": [\n    {\n      "key": "AP",\n      "name": "text"\n    }\n  ]\n}',
	);
});

test("the button Copy beside the answer copies the body from its box, without the status, and holds no copy of it", async () => {
	const page = await pageWithAnswers();

	const fold = foldOf(rowOf(page, "GET", "/api/projects"));

	assert.deepEqual(buttonsOf(fold).Copy, { "data-copy-box": "" });
	assert.match(
		fold,
		/<pre class="request answer">200\n<span class="copied-box">\{\n {2}&quot;projects&quot;[\s\S]*\}<\/span><\/pre>/,
	);
});

test("an answer is in the page once", async () => {
	const page = await pageWithAnswers();

	const fold = foldOf(rowOf(page, "GET", "/api/projects"));

	assert.equal(fold.split("&quot;projects&quot;").length - 1, 1);
});

test("an id inside an answer is no link: it is shown as the portal gave it", async () => {
	const page = await pageWithAnswers();

	const answer = answerOf(foldOf(rowOf(page, "POST", CLAIM)));

	assert.match(answer, /AP-2/);
	assert.doesNotMatch(answer, /<a /);
});

test("every address of the API has a fold once the scenario has answered, and none outside it", async () => {
	const page = await pageWithAnswers();

	const folds = (page.match(/<details class="takes">/g) ?? []).length;

	const apiAddresses = ADDRESS_LINES.api.flatMap(({ lines }) => lines);
	assert.equal(folds, apiAddresses.length);
});

test("an answer that is no JSON shows its text after its status", () => {
	const part = answerPart({ status: 200, text: "Some text.\n" }).toString();

	assert.match(
		part,
		/<pre class="request answer">200\n<span class="copied-box">Some text\.\n<\/span><\/pre>/,
	);
});

test("an answer that is not 200 shows its status and its refusal as they are", () => {
	const part = answerPart({
		status: 409,
		body: { refusal: "No." },
	}).toString();

	assert.match(
		part,
		/<pre class="request answer">409\n<span class="copied-box">\{\n {2}&quot;refusal&quot;: &quot;No.&quot;\n\}<\/span><\/pre>/,
	);
});
