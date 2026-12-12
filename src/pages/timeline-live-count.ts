import type { TimelineSessionAnswer } from "./timeline-answer.ts";

// Such as "6 sessions live, 2 sub-agents running".
export function projectLiveCountText(
	sessions: readonly TimelineSessionAnswer[],
): string {
	return `${sessionsLiveText(sessions.length)}, ${runningText(sessions)}`;
}

// Such as "2 sessions live in 2 projects, 2 sub-agents running". The projects
// counted are those with a live session.
export function allProjectsLiveCountText(
	sessionsOfProjects: readonly (readonly TimelineSessionAnswer[])[],
): string {
	const sessions = sessionsOfProjects.flat();
	if (sessions.length === 0) {
		return "no session live";
	}
	const projects = sessionsOfProjects.filter((live) => live.length > 0).length;
	return `${sessionsLiveText(sessions.length)} in ${countedText(projects, "project")}, ${runningText(sessions)}`;
}

// Such as "1 session live" or "3 sessions live".
export function sessionsLiveText(count: number): string {
	return `${countedText(count, "session")} live`;
}

// A sub-agent is running while its run has no end.
function runningText(sessions: readonly TimelineSessionAnswer[]): string {
	const running = sessions
		.flatMap(({ runs }) => runs)
		.filter(
			({ subAgentId, finishedAt }) =>
				subAgentId !== undefined && finishedAt === undefined,
		).length;
	return `${countedText(running, "sub-agent")} running`;
}

// Such as "1 project" or "2 projects".
function countedText(count: number, word: string): string {
	return `${count} ${count === 1 ? word : `${word}s`}`;
}
