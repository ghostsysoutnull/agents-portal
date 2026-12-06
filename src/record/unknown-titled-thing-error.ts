// A number a project has no slice or no epic of.
export class UnknownTitledThingError extends Error {
	constructor(project: string, thing: string, number: number | string) {
		super(
			`Project ${project} has no ${thing} ${number}: list the project's ${thing}s for their numbers.`,
		);
	}
}
