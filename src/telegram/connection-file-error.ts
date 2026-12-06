// The connection's file could not be written or removed. Its message names
// the file's path and never the key.
export class ConnectionFileError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "ConnectionFileError";
	}
}
