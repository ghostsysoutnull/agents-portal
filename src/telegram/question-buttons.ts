import type { TappedChoice } from "./button-data.ts";
import type { InlineKeyboard } from "./telegram-api.ts";

export const GREEN = { style: "success" } as const;

export const BLUE = { style: "primary" } as const;

// What a tap on a question's button does once the question is found open and
// its project's switch on: it answers the question, the bot says a line and
// nothing is recorded, or the buttons change to these.
export type TapMeaning =
	| { readonly kind: "answer"; readonly answer: string }
	| { readonly kind: "say"; readonly text: string }
	| { readonly kind: "choose"; readonly keyboard: InlineKeyboard };

// The buttons below a question's message, and what a tap on one means.
export interface QuestionButtons {
	// Undefined when the question has no buttons: its message then has no
	// reply_markup.
	findKeyboard(): InlineKeyboard | undefined;

	// Undefined when the tap names no button of these.
	findMeaning(tapped: TappedChoice): TapMeaning | undefined;
}
