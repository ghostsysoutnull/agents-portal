export class UnknownKindError extends Error {
	constructor(project: string, kind: number) {
		super(
			`There is no kind ${kind} in project ${project}: make the kind first, or read the retrospective for the kinds.`,
		);
	}
}
