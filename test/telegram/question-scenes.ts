import type { TestContext } from "node:test";
import { task } from "../api/portal.ts";
import { type Asking, SenderScene } from "./sender-scene.ts";
import { answered } from "./stand-in-telegram.ts";
import { CHAT } from "./telegram-portal.ts";

export const QUESTION = "Which of the two do I build first?";

export const OPTIONS = ["A", "B"];

// The first line of a question of session 1 of AP that holds AP-1.
export const ASKS_ON_TASK = "AP · session 1 asks, on AP-1 (The first task)";

// The buttons of a question with the options A and B.
export function buttonsOf(question: number, project = "AP"): object {
	return {
		inline_keyboard: [
			[
				{ text: "A", callback_data: `q:${project}:${question}:0` },
				{ text: "B", callback_data: `q:${project}:${question}:1` },
			],
		],
	};
}

// The text of a question's message: the first line, a blank line and the
// question's text.
export function textOf(firstLine: string, text = QUESTION): string {
	return `${firstLine}\n\n${text}`;
}

// The question's message, with its buttons, as the chat of the scene gets it.
export function questionMessage(question: number, text: string): object {
	return { chat_id: CHAT, text, reply_markup: buttonsOf(question) };
}

// AP on at noon, connected, and its session 1 holding AP-1, "The first
// task", since before the switch was turned on, so that the claim is not
// sent.
export async function sceneWithTask(
	context: TestContext,
): Promise<SenderScene> {
	const scene = await SenderScene.start(context);
	await scene.portal.post("/projects/AP/items", task("The first task"));
	await scene.portal.post("/projects/AP/items", task("The second task"));
	await scene.portal.post("/projects/AP/items/AP-1/claim", { session: 1 });
	await scene.turnOn();
	return scene;
}

// As sceneWithTask, with question 1 asked with the options A and B, or as
// given, and sent by a pass as message 77.
export async function sceneWithQuestionSent(
	context: TestContext,
	asking: Asking = { text: QUESTION, options: OPTIONS },
): Promise<SenderScene> {
	const scene = await sceneWithTask(context);
	await scene.ask(asking);
	scene.replyToMethodWith("sendMessage", answered({ message_id: 77 }));
	await scene.pass();
	scene.replyAsSent();
	scene.forgetCalls();
	return scene;
}
