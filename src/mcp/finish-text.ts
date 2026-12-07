import type { FinishAnswer, WorkItemAnswer } from "./answers.ts";
import { writeDueAfterFinish } from "./retrospective-text.ts";

// The answer of finish: the work item done, then the lines that say a
// retrospective is due, when one is.
export function writeFinished({
	item,
	retrospectiveDue,
}: FinishAnswer): string {
	return [writeDone(item), ...writeDueAfterFinish(retrospectiveDue)].join("\n");
}

function writeDone(item: WorkItemAnswer): string {
	if (item.kind !== "defect") {
		return `${item.id} is done.`;
	}
	return `${item.id} is done; its cause is ${item.cause ?? "unknown"}.`;
}
