import assert from "node:assert/strict";
import { test } from "node:test";
import type { CommitAnswer } from "../../src/pages/commit-answer.ts";
import { CommitsSection } from "../../src/pages/commits-section.ts";
import { FeedSection } from "../../src/pages/feed-section.ts";
import { TimeText } from "../../src/pages/time-text.ts";
import { portalWithTwoSessions } from "../api/portal.ts";
import { sectionOf, startRetrospective } from "./quality-portals.ts";

// Every session a page names is linked to its Session page, wherever the page
// writes the session's number. The places that have their own tests of
// their markup have the link in them; these are the places that have none.

const at = "2026-12-04T12:00:00Z";
const times = new TimeText("UTC", at);

const commit: CommitAnswer = {
	id: "7aa737f0c2d4e6f8a0b2c4d6e8f0a2b4c6d8e0f2",
	message: "AP-1: the head",
	author: "Ada Lovelace",
	at,
	state: "not-pushed",
};

const LINK_OF_SESSION_2 = '<a href="/projects/AP/sessions/2">session 2</a>';

test("the session of a commit is a link, and the author of a commit with no session is text", () => {
	const section = new CommitsSection(times, "AP").render([
		{ ...commit, session: 2 },
		commit,
	]);

	assert.match(section.toString(), new RegExp(`<td>${LINK_OF_SESSION_2}</td>`));
	assert.match(section.toString(), /<td>Ada Lovelace<\/td>/);
	assert.equal([...section.toString().matchAll(/sessions\//g)].length, 1);
});

test("an API caller in the feed is text, and a session is a link", () => {
	const feed = new FeedSection(times, "AP")
		.render([
			{ at, what: "item-created", item: "AP-7" },
			{ at, session: 2, what: "session-took-lead" },
		])
		.toString();

	assert.match(feed, /<td class="who">an API caller<\/td>/);
	assert.match(feed, new RegExp(`<td class="who">${LINK_OF_SESSION_2}</td>`));
});

test("a retrospective of the Quality page links its session in its row and in the line of the due", async () => {
	const portal = await portalWithTwoSessions();
	await startRetrospective(portal, 2);

	const { text } = await portal.getPage("/projects/AP/totals");
	const section = sectionOf(text, "Retrospectives");

	assert.match(
		section,
		/<td data-sort="2"><a href="\/projects\/AP\/sessions\/2">session 2<\/a><\/td>/,
	);
	assert.match(
		section,
		/<div class="muted">held by <a href="\/projects\/AP\/sessions\/2">session 2<\/a><\/div>/,
	);
	assert.match(
		section,
		/<p>Retrospective 1 is under way, held by <a href="\/projects\/AP\/sessions\/2">session 2<\/a>\.<\/p>/,
	);
});
