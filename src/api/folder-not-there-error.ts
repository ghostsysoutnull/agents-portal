export class FolderNotThereError extends Error {
	constructor(folder: string) {
		super(`${folder} is not there.`);
	}
}
