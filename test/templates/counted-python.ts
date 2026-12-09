import { chmodSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Extra, Repositories } from "./repositories.ts";

const EXECUTABLE = 0o755;

// A python3 first on the PATH, which counts its starts and then runs the real
// one. The hook starts python3 for each note, so its starts are the notes.
export class CountedPython {
	readonly real: string;
	readonly #folder: string;
	readonly #starts: string;

	private constructor(real: string, folder: string) {
		this.real = real;
		this.#folder = folder;
		this.#starts = join(folder, "starts");
	}

	static async make(repositories: Repositories): Promise<CountedPython> {
		const found = await repositories.run(repositories.folder, [
			"sh",
			"-c",
			"command -v python3",
		]);
		const python = new CountedPython(
			found.stdout.trim(),
			repositories.folderOf("counted-python"),
		);
		python.#write();
		return python;
	}

	// What a command runs with, so that it finds this python3 first.
	extra(): Extra {
		return { PATH: this.searchPath() };
	}

	// The PATH with this python3's folder first.
	searchPath(): string {
		return `${this.#folder}:${process.env.PATH ?? ""}`;
	}

	starts(): number {
		if (!existsSync(this.#starts)) {
			return 0;
		}
		return readFileSync(this.#starts, "utf8").split("\n").length - 1;
	}

	#write(): void {
		const wrapper = join(this.#folder, "python3");
		writeFileSync(
			wrapper,
			`#!/bin/sh\necho started >>'${this.#starts}'\nexec '${this.real}' "$@"\n`,
		);
		chmodSync(wrapper, EXECUTABLE);
	}
}
