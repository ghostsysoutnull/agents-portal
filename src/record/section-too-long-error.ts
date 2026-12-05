export class SectionTooLongError extends Error {
	constructor(section: string, length: number, limit: number) {
		super(
			`The "${section}" section is ${length} characters long and the limit is ${limit}: shorten it and hand off again.`,
		);
	}
}
