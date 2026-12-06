import type { Portal } from "./portal.ts";

// A commit's id, told apart by its last characters.
export function commitId(tail: string): string {
	return tail.padStart(40, "0");
}

type CommitOptions = { readonly at?: string; readonly message?: string };

// A commit as the script sends it, by default made at noon of 2026-12-04,
// when the test portal's clock starts.
export function stateCommit(
	id: string,
	parents: readonly string[],
	{ at = "2026-12-04T12:00:00Z", message = "A change" }: CommitOptions = {},
) {
	return { id, parents, message, author: "Ada Lovelace", at };
}

export const main = (tip: string) => ({ name: "main", tip });
export const originMain = (tip: string) => ({
	name: "main",
	remote: "origin",
	tip,
});
export const originNext = (tip: string) => ({
	name: "next",
	remote: "origin",
	tip,
});

// Sends a state of AP's repository.
export async function sendState(
	portal: Portal,
	commits: readonly object[],
	branches: readonly object[],
): Promise<void> {
	const { status } = await portal.post("/projects/AP/repository", {
		commits,
		branches,
	});
	if (status !== 200) {
		throw new Error(`The state was refused with ${status}.`);
	}
}
