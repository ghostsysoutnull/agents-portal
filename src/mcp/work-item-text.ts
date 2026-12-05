import type { WorkItemAnswer, WorkItemDetail } from "./answers.ts";
import {
	writeFinding,
	writeItemLine,
	writeLabelled,
	writeNote,
	writeSection,
} from "./text.ts";

// A work item's detail without its history: what it is, its notes, its
// findings when they were read, for a defect its cause, then the defects it
// caused when they were read.
export function writeDetail(detail: WorkItemDetail): string {
	const { item, notes, findings, defectsCaused } = detail;
	return [
		`${item.id} ${item.kind}, ${item.status}: ${item.title}`,
		writeLabelled("Description", item.description || "none"),
		...writeSection("Notes", notes.map(writeNote)),
		...(findings === undefined
			? []
			: writeSection("Findings", findings.map(writeFinding))),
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
