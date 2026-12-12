import { MessageDoesNotFitError } from "./message-does-not-fit-error.ts";
import { counted, HAS_NON_WHITE_SPACE } from "./question-fit.ts";

// A character is a UTF-16 code unit, as JavaScript counts a string's length.
const TEXT_LIMIT = 500;

export function requireMessageFits(text: string): void {
	if (!HAS_NON_WHITE_SPACE.test(text)) {
		throw new MessageDoesNotFitError(
			"The message's text is empty: write the message.",
		);
	}
	if (text.length > TEXT_LIMIT) {
		throw new MessageDoesNotFitError(
			`The message's text is ${counted(text.length)} characters long and the limit is ${counted(TEXT_LIMIT)}: shorten it.`,
		);
	}
}
