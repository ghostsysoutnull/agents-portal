import type { Logger } from "../logging/logger.ts";
import type { SessionReportCount, TakenReports } from "../record/reports.ts";

// Logs what became of each batch of reports. Telemetry is on for the whole
// machine, so the sessions of other projects send theirs too: each Claude Code
// session without a session here is logged once since the portal started.
export class ReportLines {
	readonly #logger: Logger;
	readonly #loggedWithoutSession = new Set<string>();

	constructor(logger: Logger) {
		this.#logger = logger;
	}

	log({ sessions, claudeCodeSessionsWithoutSession }: TakenReports): void {
		for (const count of sessions) {
			this.#logger.log(countLine(count));
		}
		for (const id of claudeCodeSessionsWithoutSession) {
			this.#logWithoutSession(id);
		}
	}

	#logWithoutSession(claudeCodeSessionId: string): void {
		if (this.#loggedWithoutSession.has(claudeCodeSessionId)) {
			return;
		}
		this.#loggedWithoutSession.add(claudeCodeSessionId);
		this.#logger.log(
			`reports dropped: Claude Code session ${claudeCodeSessionId} has no session here that is not ended`,
		);
	}
}

function countLine({
	project,
	session,
	recorded,
	dropped,
}: SessionReportCount): string {
	return `reports ${project} session ${session}: ${recorded} recorded, ${dropped} dropped`;
}
