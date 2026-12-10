import type { Hono } from "hono";
import type { NotReachedTimes } from "../telegram/not-reached-times.ts";
import type { ConnectionReader } from "../telegram/telegram-setup.ts";
import { feedAndWorkOf } from "./activity-work.ts";
import { answer } from "./came-back.ts";
import { liveSessionsOf } from "./live-sessions.ts";
import { sliceAndEpicOf } from "./number-and-title.ts";
import type { PortalEnv, ProjectContext } from "./portal-env.ts";
import type { PortalRecord } from "./portal-record.ts";
import { runOfSessionAnswer } from "./run-answers.ts";
import { sessionFiguresOf } from "./session-figures.ts";
import { sessionNamesOf } from "./session-names.ts";
import {
	type TelegramAnswer,
	telegramAnswer,
	withNotReachedSince,
} from "./telegram-answer.ts";
import { waitingQuestionsOf } from "./waiting-questions.ts";

export type ActivityAddressSetup = {
	readonly record: PortalRecord;
	readonly connectionFile: ConnectionReader;
	readonly notReached: NotReachedTimes;
};

// What is happening in a project now, as the Activity page shows it. Reading
// it is a sign of life of no session. The connection is read anew for each
// answer.
export class ActivityAddress {
	readonly #record: PortalRecord;
	readonly #connectionFile: ConnectionReader;
	readonly #notReached: NotReachedTimes;

	constructor({ record, connectionFile, notReached }: ActivityAddressSetup) {
		this.#record = record;
		this.#connectionFile = connectionFile;
		this.#notReached = notReached;
	}

	addTo(api: Hono<PortalEnv>): void {
		api.get("/projects/:project/activity", (context) => this.#get(context));
	}

	#get(context: ProjectContext): Response {
		const project = context.req.param("project");
		const waiting = waitingQuestionsOf(this.#record, project);
		const names = sessionNamesOf(this.#record, project);
		const { feed, work } = feedAndWorkOf(this.#record, project, {
			waiting,
			names,
		});
		return answer(context, {
			asOf: this.#record.log.now(),
			sessions: this.#liveSessions(project),
			deadSessions: this.#record.briefings.get(project).deadSessions,
			feed,
			work,
			questions: waiting.map((question) => names.withSessionName(question)),
			telegram: this.#telegram(project),
		});
	}

	#telegram(project: string): TelegramAnswer {
		const standing = telegramAnswer(
			this.#connectionFile.read(),
			this.#record.telegramSwitch.onSince(project),
		);
		return withNotReachedSince(standing, this.#notReached.find(project));
	}

	// Oldest first, each with its runs, the work item it holds and where that
	// work item is, when the human last spoke to it and how full its context is.
	#liveSessions(project: string) {
		const figuresOf = sessionFiguresOf(this.#record, project);
		return liveSessionsOf(this.#record, project).map((live) => ({
			...live,
			...figuresOf(live.session.number),
			...(live.item === undefined
				? {}
				: sliceAndEpicOf(this.#record, live.item)),
			runs: this.#record.runs
				.getOf(project, live.session.number)
				.map(runOfSessionAnswer),
		}));
	}
}
