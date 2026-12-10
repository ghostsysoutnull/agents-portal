import assert from "node:assert/strict";
import { test } from "node:test";
import { Portal } from "../api/portal.ts";
import {
	apiRequest,
	batchOf,
	FIXTURE_SESSION_ID,
} from "../telemetry/batches.ts";

async function portalWithLiveSession(): Promise<Portal> {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });
	await portal.post("/projects/AP/lead", {
		agent: "Claude Code",
		claudeCodeSessionId: FIXTURE_SESSION_ID,
	});
	portal.atTimeAfterNoon({ hours: 28, minutes: 12 });
	await portal.postLogs(
		batchOf(apiRequest(Temporal.Instant.from("2026-12-05T16:11:50Z"))),
	);
	return portal;
}

async function pageAt(portal: Portal, query: string): Promise<string> {
	const { text } = await portal.getPage(`/projects/AP/activity${query}`);
	return text;
}

function windowSwitchOf(page: string): string {
	return /The last<span class="tl-windows">(.*?)<\/span>/.exec(page)?.[1] ?? "";
}

test("the Timeline panel is the first panel of the Activity page, above Work", async () => {
	const page = await pageAt(await portalWithLiveSession(), "");

	assert.match(
		page,
		/<\/header>\n<section class="panel tl" style="--tl-step:[^"]*"><h2>Timeline <span class="count">1 session live, 0 sub-agents running<\/span><\/h2>[\s\S]*<section class="panel"><h2>Work/,
	);
});

test("the page asked with minutes reads the timeline of those minutes", async () => {
	const page = await pageAt(await portalWithLiveSession(), "?minutes=5");

	assert.match(
		windowSwitchOf(page),
		/<a [^>]*>2 min<\/a><strong>5 min<\/strong>/,
	);
	assert.match(page, /<span class="tl-time" [^>]*>16:09<\/span>/);
});

test("the page with no minutes is of the last 2", async () => {
	const page = await pageAt(await portalWithLiveSession(), "");

	assert.match(windowSwitchOf(page), /^<strong>2 min<\/strong>/);
});

for (const minutes of ["7", "", "abc", "05"]) {
	test(`a minutes of "${minutes}" gets the page as with 2`, async () => {
		const portal = await portalWithLiveSession();

		const page = await portal.getPage(
			`/projects/AP/activity?minutes=${minutes}`,
		);

		assert.equal(page.status, 200);
		assert.match(windowSwitchOf(page.text), /^<strong>2 min<\/strong>/);
	});
}

test("the models are written in the page unless the address says hidden", async () => {
	const portal = await portalWithLiveSession();

	const shown = await pageAt(portal, "?models=shown");
	const hidden = await pageAt(portal, "?minutes=5&models=hidden");

	assert.match(shown, /class="tl-model/);
	assert.doesNotMatch(hidden, /class="tl-model/);
	assert.match(
		hidden,
		/<a href="\/projects\/AP\/activity\?minutes=2&amp;models=hidden">2 min<\/a>/,
	);
});

test("the page of a project that does not exist is as it was, with any minutes", async () => {
	const page = await new Portal().getPage("/projects/NOPE/activity?minutes=x");

	assert.equal(page.status, 404);
	assert.match(page.text, /There is no project with the key NOPE/);
});

test("a project with no live session has the panel with its line", async () => {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });

	const page = await pageAt(portal, "");

	assert.match(
		page,
		/Timeline <span class="count">0 sessions live, 0 sub-agents running<\/span>/,
	);
	assert.match(page, /<p class="muted">No session is live\.<\/p>/);
});

test("of two minutes in the address the first counts", async () => {
	const page = await pageAt(
		await portalWithLiveSession(),
		"?minutes=5&minutes=10",
	);

	assert.match(windowSwitchOf(page), /<strong>5 min<\/strong>/);
});

test("the panel shows the spending the timeline answers: the largest figure, the row and the lane's figure", async () => {
	const page = await pageAt(await portalWithLiveSession(), "");

	assert.match(
		page,
		/<span class="muted">Spending now<\/span> <strong>\$0\.25<\/strong> a minute/,
	);
	assert.match(page, /<span class="sp-peak">at most \$0\.25 a minute<\/span>/);
	assert.match(
		page,
		/<span class="sp-rate muted" title="[^"]*"><strong>\$0\.25<\/strong> a minute<\/span>/,
	);
});

test("the Activity page's timeline says when a session's handoff has started", async () => {
	const portal = await portalWithLiveSession();
	await portal.post("/projects/AP/sessions/1/handing-off", {});

	const page = await pageAt(portal, "");

	assert.match(
		page,
		/<span class="tl-title tl-ho-text" title="Its handoff started at [^"]*">Handing off started<\/span>/,
	);
	assert.match(page, /<span class="tl-ev teal tl-hoev[^"]*"[^>]*>⇥<\/span>/);
});
