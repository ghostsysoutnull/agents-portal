import { SessionNameDoesNotFitError } from "./session-name-does-not-fit-error.ts";
import { findFirstProblem, SESSION_NAME_PROBLEMS } from "./text-problems.ts";

// Nothing is cut or changed: a name that fits is kept as it was given.
export function requireSessionNameFits(name: string | undefined): void {
	if (name === undefined) {
		return;
	}
	const problem = findFirstProblem(name, SESSION_NAME_PROBLEMS);
	if (problem !== undefined) {
		throw new SessionNameDoesNotFitError(problem);
	}
}
