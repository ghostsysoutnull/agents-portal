import { writeSession } from "../session-text.ts";
import type { ClaimAnswer, WorkItemDetail } from "./answers.ts";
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
	const open = claims.find(isOpen);
	const holder =
		open === undefined
			? undefined
			: writeSession(open.session, open.sessionName);
	return writeHeldStatus(item.status, holder);
}

// Such as: started, held by session 31 "commits shown"; started, not held;
// done. The holder is the session as written.
export function writeHeldStatus(
	status: string,
	holder: string | undefined,
): string {
	if (holder !== undefined) {
		return `${status}, held by ${holder}`;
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
