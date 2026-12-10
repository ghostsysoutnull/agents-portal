import assert from "node:assert/strict";
import { test } from "node:test";
import type { LiveSession } from "../../src/pages/activity-answer.ts";
import { SessionsSection } from "../../src/pages/sessions-section.ts";
import { TimeText } from "../../src/pages/time-text.ts";
import type { TimelineSessionAnswer } from "../../src/pages/timeline-answer.ts";
import {
	AS_OF,
	laneOf,
	renderedTimeline,
	timelineOf,
} from "./timeline-fixtures.ts";

const SPOKE_AT = "2026-12-04T11:46:30Z";
const SPOKE_TEXT = "13 min ago";
const SIGN_OF_LIFE = "2026-12-04T11:59:00Z";

function headOf(changes: Partial<TimelineSessionAnswer>): string {
	const page = renderedTimeline(timelineOf([laneOf(changes)]));
	return /<div class="tl-who">.*?<\/div>/s.exec(page)?.[0] ?? "";
}

function cardOf(changes: Partial<LiveSession>): string {
	const session: LiveSession = {
		session: { number: 1, agent: "Claude Code", lastSignOfLife: SIGN_OF_LIFE },
		runs: [],
		...changes,
	};
	const section = new SessionsSection(new TimeText("UTC", AS_OF), "AP");
	return (
		/<div class="session-figures">.*?<\/div>/s.exec(
			section.render([session], []).toString(),
		)?.[0] ?? ""
	);
}

test("the lane's head writes the time since the human spoke, with the clock time under the pointer", () => {
	const head = headOf({ humanSpokeAt: SPOKE_AT });

	assert.match(
		head,
		/<span class="tl-you" title="You last typed to this session, or answered a question of it, at 11:46:30\."><span class="you">you <b>13 min ago<\/b><\/span><\/span>/,
	);
});

test("the lane's head keeps an empty place for a session the human never spoke to", () => {
	assert.match(headOf({}), /<span class="tl-you"><\/span>/);
});

test("the pill reads the share, also a share over 100", () => {
	assert.match(headOf({ context: { tokens: 362420, share: 91 } }), />ctx 91%</);
	assert.match(headOf({ context: { share: 104 } }), />ctx 104%</);
});

test("the pill reads tokens in thousands with no share, and as they are under 1,000", () => {
	assert.match(headOf({ context: { tokens: 362420 } }), />ctx 362k</);
	assert.match(headOf({ context: { tokens: 999 } }), />ctx 999</);
	assert.match(headOf({ context: { tokens: 1000 } }), />ctx 1k</);
});

test("the pill's pointer words follow the share and the tokens", () => {
	const both = headOf({ context: { tokens: 362420, share: 91 } });
	const tokensOnly = headOf({ context: { tokens: 362420 } });
	const shareOnly = headOf({ context: { share: 91 } });

	assert.match(
		both,
		/title="362,420 tokens in its context\. The share is Claude Code&#39;s, of what the context holds before it is compacted\."/,
	);
	assert.match(
		tokensOnly,
		/title="362,420 tokens in its context\. No share was sent: the status line script of this machine does not send it\."/,
	);
	assert.match(
		shareOnly,
		/title="The share is Claude Code&#39;s, of what the context holds before it is compacted\."/,
	);
});

test("the lane's head keeps an empty place for a session with no context", () => {
	assert.match(headOf({}), /<span class="tl-ctx"><\/span>/);
});

test("the lane's head orders the question, the time, the context, held for, the speedometer", () => {
	const head = headOf({
		humanSpokeAt: SPOKE_AT,
		context: { share: 91 },
		questions: [
			{
				number: 5,
				askedAt: "2026-12-04T11:59:00Z",
				state: "open",
				text: "Which one?",
			},
		],
	});

	const order = ["tl-waits", "tl-you", "tl-ctx", "tl-held", "sp-rate"].map(
		(name) => head.indexOf(`class="${name}`.replace('"sp-rate', '"sp-rate')),
	);
	assert.ok(
		order.every((place) => place >= 0),
		head,
	);
	assert.deepEqual(
		order,
		[...order].sort((a, b) => a - b),
	);
});

test("a session that holds nothing keeps the three columns, with an empty held place", () => {
	const head = headOf({
		item: undefined,
		heldSince: undefined,
		humanSpokeAt: SPOKE_AT,
	});

	assert.match(
		head,
		/holds nothing<\/span><span class="tl-you".*<span class="tl-ctx"><\/span><span class="tl-held"><\/span>/,
	);
});

test("the card writes when the human spoke, and no data without it", () => {
	assert.match(
		cardOf({ humanSpokeAt: SPOKE_AT }),
		new RegExp(
			`<span class="muted">You last spoke</span> <span class="you"><b>${SPOKE_TEXT}</b></span>`,
		),
	);
	assert.match(
		cardOf({}),
		/You last spoke<\/span> <b class="muted">no data<\/b>/,
	);
});

test("the card writes the context with the pill and the tokens, each alone, or no data", () => {
	assert.match(
		cardOf({ context: { tokens: 362420, share: 91 } }),
		/Context<\/span> <span class="mark grey ctx"[^>]*>ctx 91%<\/span> <b>362,420<\/b> <span class="muted">tokens<\/span>/,
	);
	assert.match(
		cardOf({ context: { tokens: 362420 } }),
		/Context<\/span> <b>362,420<\/b> <span class="muted">tokens<\/span>/,
	);
	assert.doesNotMatch(
		cardOf({ context: { share: 91 } }),
		/tokens<\/span><\/span><span><span class="muted">Tokens/,
	);
	assert.match(cardOf({ context: { share: 91 } }), /ctx 91%<\/span><\/span>/);
	assert.match(cardOf({}), /Context<\/span> <b class="muted">no data<\/b>/);
});

test("the card puts both figures after the last sign of life", () => {
	const card = cardOf({ humanSpokeAt: SPOKE_AT, context: { share: 91 } });

	assert.ok(card.indexOf("Last sign of life") < card.indexOf("You last spoke"));
	assert.ok(card.indexOf("You last spoke") < card.indexOf("Context"));
});
