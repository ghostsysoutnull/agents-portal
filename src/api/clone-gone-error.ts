// The clone's main folder the portal knows is not there now.
export class CloneGoneError extends Error {
	constructor(folder: string) {
		super(`The clone was at ${folder}, and is not there now.`);
	}
}
