// Ends connect with status 1 before the file is written, so its line always
// says that nothing was changed.
export class ConnectFailedError extends Error {
	constructor(cause: string) {
		super(`${cause} Nothing was changed.`);
		this.name = "ConnectFailedError";
	}
}
