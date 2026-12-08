import assert from "node:assert/strict";
import { test } from "node:test";
import type { CommitAnswer } from "../../src/pages/commit-answer.ts";
import { CommitsSection } from "../../src/pages/commits-section.ts";
import { ItemView } from "../../src/pages/item-view.ts";
import { TimeText } from "../../src/pages/time-text.ts";
import { type Portal, portalWithTwoSessions } from "../api/portal.ts";
import {
	main,
	originMain,
	sendState,
	stateCommit,
} from "../api/repository-states.ts";
import { itemAnswer, noon } from "./item-answers.ts";
import { bodyRowsOf } from "./table-rows.ts";

const PROJECT = { key: "AP", name: "Agents Portal" };

function sectionOf(commits: readonly CommitAnswer[]): string {
	return new CommitsSection(new TimeText("UTC", noon), "AP")
		.render(commits)
		.toString();
}

function rowsOf(commits: readonly CommitAnswer[]): string[][] {
	return bodyRowsOf(sectionOf(commits));
}

function rowOf(commit: CommitAnswer): string[] {
	return rowsOf([commit])[0] ?? [];
}

const commit: CommitAnswer = {
	id: "7aa737f0c2d4e6f8a0b2c4d6e8f0a2b4c6d8e0f2",
	message: "AP-1: the head",
	author: "Ada Lovelace",
	at: "2026-12-04T11:30:05Z",
	branch: { name: "main" },
	session: 13,
	state: "not-pushed",
};

test("with no commit the section is a panel with its heading and no count, and No commits., muted", () => {
	assert.equal(
		sectionOf([]),
		'<section class="panel"><h2>Commits</h2><div class="panel-body">\n<p class="muted">No commits.</p>\n</div></section>',
	);
});

test("with commits the heading has their count", () => {
	assert.match(
		sectionOf([commit, commit]),
		/^<section class="panel"><h2>Commits <span class="count">2<\/span><\/h2>/,
	);
});

test("the table's columns are Time, Commit, Branch, Message, Who and State", () => {
	assert.match(
		sectionOf([commit]),
		/<thead><tr><th>Time<\/th><th>Commit<\/th><th>Branch<\/th><th>Message<\/th><th>Who<\/th><th>State<\/th><\/tr><\/thead>/,
	);
});

test("a row has the time, the short id, the branch, the message, the session and the state", () => {
	assert.deepEqual(rowOf(commit), [
		"11:30:05",
		"7aa737f",
		"main",
		"AP-1: the head",
		"session 13",
		"not pushed",
	]);
});

test("the rows are in the order of the answer, not of their times", () => {
	const earlier = { ...commit, id: "1234567890", at: "2026-12-04T11:00:00Z" };

	assert.deepEqual(
		rowsOf([commit, earlier]).map(([, id]) => id),
		["7aa737f", "1234567"],
	);
});

test("a commit with no session reads its author as its who", () => {
	const { session: _, ...withNoSession } = commit;

	assert.equal(rowOf(withNoSession)[4], "Ada Lovelace");
});

test("a commit on a remote's branch has its remote and a slash before the name", () => {
	const onRemote = { ...commit, branch: { name: "main", remote: "origin" } };

	assert.equal(rowOf(onRemote)[2], "origin/main");
});

test("a commit with no branch has an empty Branch", () => {
	const { branch: _, ...onNoBranch } = commit;

	assert.equal(rowOf(onNoBranch)[2], "");
});

test("a commit with an empty message has an empty Message", () => {
	assert.equal(rowOf({ ...commit, message: "" })[3], "");
});

test("a commit made on another day than the page was loaded has its date before its time", () => {
	const earlier = { ...commit, at: "2026-12-03T09:00:00Z" };

	assert.equal(rowOf(earlier)[0], "2026-12-03 09:00:00");
});

test("the short id and the message are no links, and the message is text", () => {
	const section = sectionOf([{ ...commit, message: "<b> AP-1" }]);

	assert.doesNotMatch(
		section.replace(/<a href="\/projects\/AP\/sessions\/\d+">[^<]*<\/a>/g, ""),
		/<a /,
	);
	assert.match(section, /<td>&lt;b&gt; AP-1<\/td>/);
});

test("three commits, one in each state, have the three marks of the states", () => {
	const section = sectionOf([
		{ ...commit, state: "pushed" },
		{ ...commit, state: "not-pushed" },
		{ ...commit, state: "on-no-branch" },
	]);

	assert.match(
		section,
		/^<section class="panel"><h2>Commits <span class="count">3<\/span><\/h2>/,
	);
	assert.match(
		section,
		/<span class="mark green">pushed<\/span>[\s\S]*<span class="mark amber">not pushed<\/span>[\s\S]*<span class="mark grey">no longer on a branch<\/span>/,
	);
});

test("no row reads names no work item", () => {
	assert.doesNotMatch(sectionOf([commit]), /names no work item/);
});

test("the section stands after Defects caused and before History", () => {
	const page = new ItemView(PROJECT, itemAnswer({ commits: [commit] }), "UTC")
		.render()
		.toString();

	assert.match(
		page,
		/<h2>Defects caused<\/h2>[\s\S]*<h2>Commits <span class="count">1<\/span><\/h2>[\s\S]*7aa737f[\s\S]*<h2>History<\/h2>/,
	);
});

test("the section is there on a done defect", () => {
	const answer = itemAnswer({ commits: [commit] });
	const doneDefect = itemAnswer({
		item: { ...answer.item, kind: "defect", status: "done" },
		commits: [commit],
	});

	const page = new ItemView(PROJECT, doneDefect, "UTC").render().toString();

	assert.match(page, /<h2>Commits <span class="count">1<\/span><\/h2>/);
});

const ofAp1 = "a".repeat(40);

// The project AP with its task AP-1 claimed by session 1, and a state of its
// repository with a commit of AP-1 on main, not pushed.
async function portalWithACommitOfAp1(): Promise<Portal> {
	const portal = await portalWithTwoSessions();
	await portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	await sendState(
		portal,
		[stateCommit(ofAp1, [], { message: "AP-1: a change" })],
		[main(ofAp1)],
	);
	return portal;
}

// The section Commits of AP-1's Item page as the portal gives it.
async function commitsSectionOfPortal(portal: Portal): Promise<string> {
	const { text } = await portal.getPage("/projects/AP/items/AP-1");
	return /<h2>Commits[\s\S]*?(<\/table>|<\/p>)/.exec(text)?.[0] ?? "";
}

test("the section reads a commit not pushed from what the work item address answers", async () => {
	const portal = await portalWithACommitOfAp1();

	const section = await commitsSectionOfPortal(portal);

	assert.deepEqual(bodyRowsOf(section), [
		[
			"12:00:00",
			"aaaaaaa",
			"main",
			"AP-1: a change",
			"session 1",
			"not pushed",
		],
	]);
});

test("the section reads a commit as pushed once the work item address answers it so", async () => {
	const portal = await portalWithACommitOfAp1();
	await sendState(portal, [], [main(ofAp1), originMain(ofAp1)]);

	const section = await commitsSectionOfPortal(portal);

	assert.deepEqual(bodyRowsOf(section), [
		["12:00:00", "aaaaaaa", "main", "AP-1: a change", "session 1", "pushed"],
	]);
});

test("the section reads the author of a commit no session made from what the work item address answers", async () => {
	const portal = await portalWithTwoSessions();
	await sendState(
		portal,
		[stateCommit(ofAp1, [], { message: "AP-1: a change" })],
		[main(ofAp1)],
	);

	const section = await commitsSectionOfPortal(portal);

	assert.equal(bodyRowsOf(section)[0]?.[4], "Ada Lovelace");
});
