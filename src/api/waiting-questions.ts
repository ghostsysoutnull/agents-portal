import type { Question } from "../record/questions.ts";
import type { PortalRecord } from "./portal-record.ts";

// A question that waits for the human's answer, with the title of its work
// item when it has one.
export type WaitingQuestion = Question & { readonly itemTitle?: string };

// The project's open questions, the one that waited longest first: a
// question's number follows the time it was asked. The work items are read
// once for all, the archived among them.
export function waitingQuestionsOf(
	record: PortalRecord,
	project: string,
): readonly WaitingQuestion[] {
	const waiting = record.questions
		.getAll(project)
		.filter(({ state }) => state === "open");
	if (waiting.length === 0) {
		return [];
	}
	const titles = new Map(
		record.workItems
			.getAllWithArchived(project)
			.map(({ id, title }) => [id, title]),
	);
	return waiting.map((question) => withItemTitle(question, titles));
}

function withItemTitle(
	question: Question,
	titles: ReadonlyMap<string, string>,
): WaitingQuestion {
	const itemTitle =
		question.item === undefined ? undefined : titles.get(question.item);
	return itemTitle === undefined ? question : { ...question, itemTitle };
}
