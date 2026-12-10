import assert from "node:assert/strict";
import { test } from "node:test";
import { Html, plainTextOf } from "../../src/pages/html.ts";
import {
	DEFAULT_CHOICE,
	laneOf,
	renderedTimeline,
	runOf,
	timelineOf,
} from "./timeline-fixtures.ts";

function headingOf(markup: string): string {
	return (
		/<h2>([\s\S]*?)<\/h2>/.exec(markup)?.[1]?.replace(/<[^>]*>/g, "") ?? ""
	);
}

function hrefsOf(markup: string): string[] {
	return [...markup.matchAll(/<a href="([^"]*)">([^<]*)<\/a>/g)].map(
		([, href, words]) => `${words} ${href?.replaceAll("&amp;", "&")}`,
	);
}

// The links of the two switches: those to the Activity page with a choice.
function switchLinksOf(markup: string): string[] {
	return hrefsOf(markup).filter((link) => link.includes("/activity?"));
}

test("the heading counts sessions and sub-agents, in the plural", () => {
	const subAgent = runOf({ subAgentId: "a", subAgentType: "developer" });
	const answer = timelineOf([
		laneOf({ runs: [runOf(), subAgent, { ...subAgent, subAgentId: "b" }] }),
		laneOf({ session: { number: 38 } }),
	]);

	assert.equal(
		headingOf(renderedTimeline(answer)),
		"Timeline 2 sessions live, 2 sub-agents running",
	);
});

test("the heading counts one session and one sub-agent in the singular", () => {
	const subAgent = runOf({ subAgentId: "a", subAgentType: "developer" });
	const answer = timelineOf([laneOf({ runs: [runOf(), subAgent] })]);

	assert.equal(
		headingOf(renderedTimeline(answer)),
		"Timeline 1 session live, 1 sub-agent running",
	);
});

test("a sub-agent that finished is not counted as running, and the main run never is", () => {
	const finished = runOf({
		subAgentId: "a",
		finishedAt: "2026-12-04T11:59:30Z",
	});
	const answer = timelineOf([laneOf({ runs: [runOf(), finished] })]);

	assert.equal(
		headingOf(renderedTimeline(answer)),
		"Timeline 1 session live, 0 sub-agents running",
	);
});

test("with no live session the panel has its heading and one line", () => {
	const markup = renderedTimeline(timelineOf([]));

	assert.equal(
		headingOf(markup),
		"Timeline 0 sessions live, 0 sub-agents running",
	);
	assert.match(markup, /<p class="muted">No session is live\.<\/p>/);
	assert.doesNotMatch(markup, /tl-lane|tl-top/);
});

test("the switch of the minutes lights the one shown and links the others, with 2 minutes written too", () => {
	const markup = renderedTimeline(timelineOf([laneOf()], { minutes: 5 }), {
		minutes: "5",
		modelsHidden: false,
	});

	assert.match(
		markup,
		/The last<span class="tl-windows"><a [^>]*>2 min<\/a><strong>5 min<\/strong>/,
	);
	assert.deepEqual(switchLinksOf(markup).slice(0, 3), [
		"2 min /projects/AP/activity?minutes=2",
		"10 min /projects/AP/activity?minutes=10",
		"30 min /projects/AP/activity?minutes=30",
	]);
});

test("the switch of the models lights the one shown and links the other", () => {
	const shown = renderedTimeline(timelineOf([laneOf()]));
	const hidden = renderedTimeline(timelineOf([laneOf()]), {
		...DEFAULT_CHOICE,
		modelsHidden: true,
	});

	assert.match(
		shown,
		/Models<span class="tl-windows"><strong>shown<\/strong><a href="[^"]*">hidden<\/a>/,
	);
	assert.match(
		hidden,
		/Models<span class="tl-windows"><a href="[^"]*">shown<\/a><strong>hidden<\/strong>/,
	);
});

test("each link of a switch keeps what the other switch holds, the models written only when hidden", () => {
	const answer = timelineOf([laneOf()], { minutes: 10 });

	const hidden = switchLinksOf(
		renderedTimeline(answer, { minutes: "10", modelsHidden: true }),
	);
	const shown = switchLinksOf(
		renderedTimeline(answer, { minutes: "10", modelsHidden: false }),
	);

	assert.deepEqual(hidden, [
		"2 min /projects/AP/activity?minutes=2&models=hidden",
		"5 min /projects/AP/activity?minutes=5&models=hidden",
		"30 min /projects/AP/activity?minutes=30&models=hidden",
		"shown /projects/AP/activity?minutes=10",
	]);
	assert.deepEqual(shown, [
		"2 min /projects/AP/activity?minutes=2",
		"5 min /projects/AP/activity?minutes=5",
		"30 min /projects/AP/activity?minutes=30",
		"hidden /projects/AP/activity?minutes=10&models=hidden",
	]);
});

test("a lane's head has the session linked, the work item with its kind and title, and how long it is held", () => {
	const markup = renderedTimeline(timelineOf([laneOf()]));

	assert.match(
		markup,
		/<div class="tl-who"><span class="tl-pulse" title="[^"]*"><\/span><strong><a href="\/projects\/AP\/sessions\/37">Session 37<\/a><\/strong> <a href="\/projects\/AP\/items\/AP-118">AP-118<\/a> <span class="mark blue">feature<\/span> <span class="tl-title">A tap answers a question<\/span><span class="tl-you"><\/span><span class="tl-ctx"><\/span><span class="tl-held muted">held for 44 min<\/span><span class="sp-rate[^"]*"[^>]*>[^<]*<\/span><\/div>/,
	);
});

test("a session that holds nothing is muted, and has no length", () => {
	const { item: _item, heldSince: _heldSince, ...holdsNothing } = laneOf();

	const markup = renderedTimeline(timelineOf([holdsNothing]));

	assert.match(markup, /<div class="tl-lane tl-quiet">/);
	assert.match(
		markup,
		/<strong><a [^>]*>Session 37<\/a><\/strong> <span class="muted">holds nothing<\/span>(?:<span class="[^"]*"[^>]*><\/span>)*<span class="sp-rate[^"]*"[^>]*>[^<]*<\/span><\/div>/,
	);
	assert.doesNotMatch(markup, /held for/);
});

test("the legend says its words, in its order, without the hatching", () => {
	const markup = renderedTimeline(timelineOf([laneOf()]));

	const legend = plainTextOf(
		new Html(/<div class="tl-legend[\s\S]*?<\/div>/.exec(markup)?.[0] ?? ""),
	);

	assert.equal(
		legend,
		"spending: the estimated money of the model requests of the 60 seconds before, as money a minutea run, from its start to its endit reported in those 5 seconds, brighter with more output▶ claimed ✓ done ◆ finding ▲ defect ● commit ✎ note ⇥ its handoff started it reported in the last 15 seconds? a question waits for your answer, to its answer ↵The right edge is now. A report comes after the work it tells of.",
	);
	assert.doesNotMatch(markup, /tl-unknown|A sample/);
});

test("a title with markup in it arrives escaped", () => {
	const lane = laneOf({
		item: { id: "AP-1", kind: "task", title: "<b>x</b> & y" },
	});

	const markup = renderedTimeline(timelineOf([lane]));

	assert.match(markup, /&lt;b&gt;x&lt;\/b&gt; &amp; y/);
});
