import type {
	ClaimAnswer,
	FinishAnswer,
	WorkItemAnswer,
	WorkItemDetail,
} from "./answers.ts";
import type { RetrospectiveLines } from "./retrospective-lines.ts";
import {
	writeFinding,
	writeItemLine,
	writeLabelled,
	writeNote,
	writeSection,
} from "./text.ts";

// A work item's detail without its history: what it is and, when its claims
// were read, who holds it; its notes, its findings when they were read, for a
// defect its cause, then the defects it caused when they were read.
export function writeDetail(detail: WorkItemDetail): string {
	const { item, notes, findings, defectsCaused } = detail;
	return [
		`${item.id} ${item.kind}, ${writeStatus(detail)}: ${item.title}`,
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

function writeStatus({ item, claims }: WorkItemDetail): string {
	if (claims === undefined) {
		return item.status;
	}
	return writeHeldStatus(item.status, claims.find(isOpen)?.session);
}

// Such as: started, held by session 31; started, not held; done.
export function writeHeldStatus(
	status: string,
	heldBy: number | undefined,
): string {
	if (heldBy !== undefined) {
		return `${status}, held by session ${heldBy}`;
	}
	return status === "started" ? `${status}, not held` : status;
}

function isOpen(claim: ClaimAnswer): boolean {
	return claim.endedAt === undefined;
}

function writeCause({ item, cause }: WorkItemDetail): string {
	if (cause !== undefined) {
		return writeItemLine(cause);
	}
	return item.cause ?? "none recorded";
}

export function writeFinished(
	{ item, retrospectiveDue }: FinishAnswer,
	retrospectiveLines: RetrospectiveLines,
): string {
	return [
		writeDone(item),
		...retrospectiveLines.writeAfterFinish(retrospectiveDue),
	].join("\n");
}

function writeDone(item: WorkItemAnswer): string {
	if (item.kind !== "defect") {
		return `${item.id} is done.`;
	}
	return `${item.id} is done; its cause is ${item.cause ?? "unknown"}.`;
}
