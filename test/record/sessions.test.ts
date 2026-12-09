import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { Actor } from "../../src/record/event.ts";
import { EventLog } from "../../src/record/event-log.ts";
import { Projects } from "../../src/record/projects.ts";
import { type Session, Sessions } from "../../src/record/sessions.ts";
import { UnknownProjectError } from "../../src/record/unknown-project-error.ts";
import { UnknownSessionError } from "../../src/record/unknown-session-error.ts";
import { readingsOf } from "./readings-of.ts";

const noon = Temporal.Instant.from("2026-12-04T12:00:00Z");
const api: Actor = { kind: "api" };

const lead = {
	project: "AP",
	agent: "Claude Code",
	claudeCodeSessionId: "61cf5e7e-7fa6",
};

type Setup = {
	readonly log: EventLog;
	readonly sessions: Sessions;
	readonly setTime: (instant: Temporal.Instant) => void;
};

function recordWithTwoProjects(): Setup {
	let now = noon;
	const log = new EventLog(new DatabaseSync(":memory:"), { now: () => now });
	const projects = new Projects(log, readingsOf(log));
	projects.create({ key: "AP", name: "Agents Portal" }, api);
	projects.create({ key: "XY", name: "Another project" }, api);
	return {
		log,
		sessions: new Sessions(log, projects),
		setTime: (instant) => {
			now = instant;
		},
	};
}

test("a session's number is counted within its project, from 1", () => {
	const { sessions } = recordWithTwoProjects();

	const numbers = [sessions.open(lead), sessions.open(lead)];

	assert.deepEqual(numbers, [1, 2]);
});

test("each project counts its own sessions", () => {
	const { sessions } = recordWithTwoProjects();
	sessions.open(lead);

	const number = sessions.open({ ...lead, project: "XY" });

	assert.equal(number, 1);
});

test("a session is read back with its number, its agent and its Claude Code session id", () => {
	const { sessions } = recordWithTwoProjects();

	const number = sessions.open(lead);

	const session = withoutTimes(sessions.get("AP", number));
	assert.deepEqual(session, {
		number: 1,
		agent: "Claude Code",
		claudeCodeSessionId: "61cf5e7e-7fa6",
		state: "live",
	});
});

test("a session is read back with the folder it works in, as it was given", () => {
	const { sessions } = recordWithTwoProjects();

	const number = sessions.open({
		...lead,
		folder: "/home/me/agents portal-ui/",
	});

	const session = withoutTimes(sessions.get("AP", number));
	assert.deepEqual(session, {
		number: 1,
		agent: "Claude Code",
		claudeCodeSessionId: "61cf5e7e-7fa6",
		folder: "/home/me/agents portal-ui/",
		state: "live",
	});
});

test("the folder is kept on the session's start, beside its agent", () => {
	const { log, sessions } = recordWithTwoProjects();

	sessions.open({ ...lead, folder: "/home/me/agents-portal" });

	const started = log
		.getEvents("AP")
		.find((event) => event.kind === "session-started");
	assert.deepEqual(started?.details, {
		agent: "Claude Code",
		claudeCodeSessionId: "61cf5e7e-7fa6",
		folder: "/home/me/agents-portal",
	});
});

test("a session opened with no folder has none, among sessions that have one", () => {
	const { sessions } = recordWithTwoProjects();
	sessions.open({ ...lead, folder: "/home/me/agents-portal" });

	const number = sessions.open(lead);

	assert.equal("folder" in sessions.get("AP", number), false);
	assert.equal(sessions.get("AP", 1).folder, "/home/me/agents-portal");
});

test("a session of an agent other than Claude Code has no Claude Code session id", () => {
	const { sessions } = recordWithTwoProjects();

	const number = sessions.open({ project: "AP", agent: "Another agent" });

	const session = withoutTimes(sessions.get("AP", number));
	assert.deepEqual(session, {
		number: 1,
		agent: "Another agent",
		state: "live",
	});
});

test("a session started when it was opened", () => {
	const { sessions, setTime } = recordWithTwoProjects();
	setTime(noon.add({ minutes: 5 }));

	const number = sessions.open(lead);

	assert.equal(
		sessions.get("AP", number).startedAt.toString(),
		"2026-12-04T12:05:00Z",
	);
});

test("opening a session adds one session-started event, done by the session itself", () => {
	const { log, sessions } = recordWithTwoProjects();

	sessions.open(lead);

	const added = log
		.getEvents("AP")
		.filter((event) => event.kind === "session-started")
		.map(({ actor, details }) => ({ actor, details }));
	assert.deepEqual(added, [
		{
			actor: { kind: "session", session: 1 },
			details: { agent: "Claude Code", claudeCodeSessionId: "61cf5e7e-7fa6" },
		},
	]);
});

test("a second session can be opened while the first is live", () => {
	const { sessions } = recordWithTwoProjects();
	sessions.open(lead);

	sessions.open({ project: "AP", agent: "Another agent" });

	const agents = sessions.getAll("AP").map((session) => session.agent);
	assert.deepEqual(agents, ["Claude Code", "Another agent"]);
});

test("a project's sessions leave out those of other projects", () => {
	const { sessions } = recordWithTwoProjects();
	sessions.open(lead);
	sessions.open({ project: "XY", agent: "Another agent" });

	const agents = sessions.getAll("AP").map((session) => session.agent);

	assert.deepEqual(agents, ["Claude Code"]);
});

test("a project with no sessions has an empty list of them", () => {
	const { sessions } = recordWithTwoProjects();

	assert.deepEqual(sessions.getAll("AP"), []);
});

test("a lead on a project that does not exist is refused", () => {
	const { sessions } = recordWithTwoProjects();

	const open = () => sessions.open({ ...lead, project: "ZZ" });

	assert.throws(open, UnknownProjectError);
});

test("a refused lead opens no session", () => {
	const { log, sessions } = recordWithTwoProjects();

	assert.throws(() => sessions.open({ ...lead, project: "ZZ" }));

	assert.deepEqual(log.getEvents("ZZ"), []);
});

test("listing the sessions of a project that does not exist is refused", () => {
	const { sessions } = recordWithTwoProjects();

	assert.throws(() => sessions.getAll("ZZ"), UnknownProjectError);
});

test("getting a session that does not exist is refused", () => {
	const { sessions } = recordWithTwoProjects();
	sessions.open(lead);

	assert.throws(() => sessions.get("AP", 2), UnknownSessionError);
});

test("a second Sessions on the same log reads what the first one opened", () => {
	const { log, sessions } = recordWithTwoProjects();
	sessions.open(lead);

	const second = new Sessions(log, new Projects(log, readingsOf(log)));

	assert.equal(second.get("AP", 1).agent, "Claude Code");
});

function withoutTimes(session: Session) {
	const { startedAt: _startedAt, lastSignOfLife: _last, ...rest } = session;
	return rest;
}
