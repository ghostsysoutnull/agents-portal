export class NotMainFolderError extends Error {
	constructor(folder: string, mainFolder: string) {
		super(`${folder} is not the main folder of its clone: ${mainFolder} is.`);
	}
}
