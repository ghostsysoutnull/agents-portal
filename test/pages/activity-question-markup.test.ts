import assert from "node:assert/strict";
import { test } from "node:test";
import { ActivityView } from "../../src/pages/activity-view.ts";
import { DEFAULT_CHOICE, laneOf, timelineOf } from "./timeline-fixtures.ts";

// A project's Activity page writes its dialog, the data of its questions and
// the opener in a lane as it did before the page of all projects had them:
// the markup below was taken from the page before that change.

const AS_OF = "2026-12-04T12:00:00Z";

const DIALOG = `<dialog class="q-dialog" id="q-dialog" data-questions-address="/api/projects/AP/questions">
<header><div><strong class="q-title"></strong> <span class="muted q-meta"></span></div><button type="button" class="q-close" aria-label="Close" title="Close">×</button></header>
<div class="q-body">
<div class="q-stale"><span class="q-stale-icon">⏱</span><div><strong class="q-stale-head"></strong><span class="muted q-stale-more"></span></div></div>
<div class="q-text"></div>
<p class="q-foot muted q-how" hidden>Click an option to answer. It goes to the session that asked, as if typed at its terminal.</p>
<p class="q-foot muted q-terminal" hidden>Answer at the terminal of <span class="q-session"></span>.</p>
<p class="q-gone" hidden>Question <span class="q-number"></span> is no longer open.</p>
<p class="q-outcome" hidden></p>
</div>
<div class="q-countdown" hidden></div>
</dialog>`;

const DATA = String.raw`<script type="application/json" id="waiting-questions">[{"number":63,"session":48,"sessionName":"answers","about":"session 48 \"answers\", on AP-119 (Answer \u003con> the page) · waits for 3 min","text":"1. Which?\nA. The page\nZ. All","hasOptions":true}]</script>`;

const LANE_OPENER =
	'<span class="tl-waits"><button type="button" class="q-open" data-question="63" title="Open question 63 and answer it">? waits for your answer, for 3 min</button></span>';

function projectPage(): string {
	const question = {
		number: 63,
		session: 48,
		text: "1. Which?\nA. The page\nZ. All",
		askedAt: "2026-12-04T11:57:00Z",
	};
	const lane = laneOf({ questions: [{ ...question, state: "open" }] });
	return new ActivityView(
		{ key: "AP", name: "Agents Portal" },
		{
			activity: {
				asOf: AS_OF,
				telegram: { connected: false, on: false },
				sessions: [],
				deadSessions: [],
				feed: [],
				work: { started: [], doneToday: [], open: 0 },
				questions: [
					{
						...question,
						sessionName: "answers",
						item: "AP-119",
						itemTitle: "Answer <on> the page",
						options: ["A", "Z"],
					},
				],
			},
			timeline: timelineOf([lane]),
			chosen: DEFAULT_CHOICE,
		},
		"UTC",
	)
		.render()
		.toString();
}

test("a project's page writes its dialog as before", () => {
	assert.equal(/<dialog[\s\S]*?<\/dialog>/.exec(projectPage())?.[0], DIALOG);
});

test("a project's page writes the data of its questions as before", () => {
	assert.equal(
		/<script type="application\/json"[\s\S]*?<\/script>/.exec(
			projectPage(),
		)?.[0],
		DATA,
	);
});

test("a project's page writes the opener in a lane as before", () => {
	assert.equal(
		/<span class="tl-waits">[\s\S]*?<\/span>/.exec(projectPage())?.[0],
		LANE_OPENER,
	);
});
