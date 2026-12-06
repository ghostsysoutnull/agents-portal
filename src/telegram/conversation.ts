// Shows a question on the output and reads the line that answers it, or
// undefined when the input ended first.
export interface Prompt {
	ask(question: string): Promise<string | undefined>;
	// The same, with the answer not shown while it is typed.
	askHidden(question: string): Promise<string | undefined>;
}

export interface Output {
	write(text: string): void;
}

export type Outputs = {
	readonly output: Output;
	readonly errorOutput: Output;
};

// What a command says to the human and asks them. A line that ends a command
// with status 1 goes to the error output, and every other to the output.
export class Conversation {
	readonly #prompt: Prompt;
	readonly #outputs: Outputs;

	constructor(prompt: Prompt, outputs: Outputs) {
		this.#prompt = prompt;
		this.#outputs = outputs;
	}

	say(line: string): void {
		this.#outputs.output.write(`${line}\n`);
	}

	fail(line: string): void {
		this.#outputs.errorOutput.write(`${line}\n`);
	}

	async isYes(question: string): Promise<boolean> {
		const answer = await this.#prompt.ask(question);
		return answer?.trim().toLowerCase() === "y";
	}

	// Spaces and line ends around it are taken off: a pasted key often has
	// them. The empty text when none was given.
	async askKey(question: string): Promise<string> {
		const answer = await this.#prompt.askHidden(question);
		return answer?.trim() ?? "";
	}
}
