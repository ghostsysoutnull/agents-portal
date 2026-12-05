export class UnknownProjectError extends Error {
	constructor(key: string) {
		super(`There is no project with the key ${key}: create it first.`);
	}
}
