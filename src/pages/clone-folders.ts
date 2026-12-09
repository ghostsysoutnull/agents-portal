import { basename, dirname } from "node:path";

// Where a clone's folders stand: the folder its main folder is in.
export class CloneFolders {
	readonly #parent: string;

	constructor(mainFolder: string) {
		this.#parent = dirname(mainFolder);
	}

	// The folder they stand in, with a / at its end.
	parentText(): string {
		return this.#parent.endsWith("/") ? this.#parent : `${this.#parent}/`;
	}

	// A folder's last part when it stands directly in that folder, and its
	// whole path otherwise.
	folderText(folder: string): string {
		return dirname(folder) === this.#parent ? basename(folder) : folder;
	}
}
