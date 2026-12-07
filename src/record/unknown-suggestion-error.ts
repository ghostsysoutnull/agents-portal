export class UnknownSuggestionError extends Error {
	constructor(project: string, suggestion: number | string) {
		super(
			`There is no suggestion ${suggestion} in project ${project}: read the retrospective for the suggestions.`,
		);
	}
}
