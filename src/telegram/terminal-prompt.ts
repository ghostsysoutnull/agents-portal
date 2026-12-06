import { createInterface, type Interface } from "node:readline";
import { type Readable, Writable } from "node:stream";
import type { Prompt } from "./conversation.ts";

export type PromptInput = Readable & { readonly isTTY?: boolean };
export type PromptOutput = Writable & { readonly isTTY?: boolean };

// Asks on the terminal, or on what is piped in. Piped input brings all its
// lines at once, so they are kept for the questions in their order. At a
// terminal a line typed before its question was shown is dropped: Enter
// pressed while connect waits for a message answers nothing.
export class TerminalPrompt implements Prompt {
	readonly #readline: Interface;
	readonly #output: PromptOutput;
	readonly #isTerminal: boolean;
	readonly #keptLines: string[] = [];
	#waiting: ((line: string | undefined) => void) | undefined;
	#isHidden = false;
	#isClosed = false;

	constructor(input: PromptInput, output: PromptOutput) {
		this.#output = output;
		this.#isTerminal = input.isTTY === true;
		this.#readline = createInterface({
			input,
			output: this.#echo(),
			terminal: this.#isTerminal,
		});
		this.#readline.on("line", (line) => this.#take(line));
		this.#readline.on("close", () => this.#end());
		// readline takes Ctrl+C at a terminal: let it stop the command again.
		this.#readline.on("SIGINT", () => {
			this.close();
			process.kill(process.pid, "SIGINT");
		});
	}

	ask(question: string): Promise<string | undefined> {
		this.#show(question);
		return this.#nextLine();
	}

	async askHidden(question: string): Promise<string | undefined> {
		this.#show(question);
		this.#isHidden = true;
		const line = await this.#nextLine();
		this.#isHidden = false;
		if (this.#isTerminal) {
			this.#output.write("\n");
		}
		return line;
	}

	close(): void {
		this.#readline.close();
	}

	#take(line: string): void {
		const waiting = this.#waiting;
		this.#waiting = undefined;
		if (waiting !== undefined) {
			waiting(line);
		} else if (!this.#isTerminal) {
			this.#keptLines.push(line);
		}
	}

	#end(): void {
		this.#isClosed = true;
		this.#waiting?.(undefined);
		this.#waiting = undefined;
	}

	// Once the input has ended, readline shows nothing more.
	#show(question: string): void {
		if (this.#isClosed) {
			this.#output.write(question);
			return;
		}
		this.#readline.setPrompt(question);
		this.#readline.prompt();
	}

	#nextLine(): Promise<string | undefined> {
		if (this.#keptLines.length > 0 || this.#isClosed) {
			return Promise.resolve(this.#keptLines.shift());
		}
		return new Promise((resolve) => {
			this.#waiting = resolve;
		});
	}

	// What readline shows of the typing, left out while the answer is hidden.
	#echo(): Writable {
		return new Writable({
			write: (chunk, _encoding, done) => {
				if (!this.#isHidden) {
					this.#output.write(chunk);
				}
				done();
			},
		});
	}
}
