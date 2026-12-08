import type { AnswerPlace } from "../record/questions.ts";

// Where a question was answered, as the pages say it after "answered".
export const ANSWER_PLACES: Readonly<Record<AnswerPlace, string>> = {
	terminal: "at the terminal",
	telegram: "on Telegram",
	page: "on the page",
};
