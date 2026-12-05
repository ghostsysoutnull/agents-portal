export class NotJsonError extends Error {
	constructor() {
		super(
			"A write is accepted only as JSON: send the body with the content type application/json.",
		);
	}
}
