export class ProjectKeyTakenError extends Error {
	constructor(key: string) {
		super(`The project key ${key} is taken: choose another key.`);
	}
}
