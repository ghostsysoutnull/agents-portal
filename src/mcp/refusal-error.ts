import type { Refusal } from "./answers.ts";

// A call the portal refused, in one line, and for a project that does not
// exist, a second line with the keys of those that do.
export class RefusalError extends Error {
	// The refusal's one line, without the projects that exist.
	readonly refusal: string;

	constructor({ refusal, projects }: Refusal) {
		super(
			projects === undefined
				? refusal
				: `${refusal}\nProjects that exist: ${listKeys(projects)}.`,
		);
		this.refusal = refusal;
	}
}

function listKeys(projects: readonly { readonly key: string }[]): string {
	return projects.map(({ key }) => key).join(", ") || "none";
}
