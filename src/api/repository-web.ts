import type { PortalRecord } from "./portal-record.ts";

// The web address of the project's repository on GitHub, as the Project, Item,
// Slice and Epic pages link a path in a text to its file there. Left out while
// the portal has no remote of the project.
export function repositoryWebOf(
	{ commits }: Pick<PortalRecord, "commits">,
	project: string,
): object {
	const repositoryWeb = commits.findRepositoryWeb(project);
	return repositoryWeb === undefined ? {} : { repositoryWeb };
}
