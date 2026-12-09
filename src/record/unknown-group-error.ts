// A number a project has no slice or no epic of.
export class UnknownGroupError extends Error {
	constructor(project: string, group: string, number: number | string) {
		super(
			`Project ${project} has no ${group} ${number}: list the project's ${group}s for their numbers.`,
		);
	}
}
