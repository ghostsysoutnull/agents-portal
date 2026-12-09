import { realpath, stat } from "node:fs/promises";

// The folder with every symbolic link followed, as git gives a folder, or
// undefined when it is not there or is not a folder.
export async function findRealFolder(
	folder: string,
): Promise<string | undefined> {
	try {
		const real = await realpath(folder);
		return (await stat(real)).isDirectory() ? real : undefined;
	} catch {
		return undefined;
	}
}
