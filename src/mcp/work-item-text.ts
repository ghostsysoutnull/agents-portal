import type { WorkItemAnswer, WorkItemDetail } from "./answers.ts";
import { writeItemLine, writeNote, writeSection } from "./text.ts";

// A work item's detail without its history: what it is, its notes, and for a
// defect its cause, then the defects it caused when they were read.
export function writeDetail(detail: WorkItemDetail): string {
	const { item, notes, defectsCaused } = detail;
	return [
		`${item.id} ${item.kind}, ${item.status}: ${item.title}`,
		`Description: ${item.description || "none"}`,
		...writeSection("Notes", notes.map(writeNote)),
		...(item.kind === "defect" ? [`Cause: ${writeCause(detail)}`] : []),
		...(defectsCaused === undefined
			? []
			: writeSection("Defects caused", defectsCaused.map(writeItemLine))),
	].join("\n");
}

function writeCause({ item, cause }: WorkItemDetail): string {
	if (cause !== undefined) {
		return writeItemLine(cause);
	}
	return item.cause ?? "none recorded";
}

export function writeFinished(item: WorkItemAnswer): string {
	if (item.kind !== "defect") {
		return `${item.id} is done.`;
	}
	return `${item.id} is done; its cause is ${item.cause ?? "unknown"}.`;
}
