import { z } from "zod";
import type { WorkItemKind } from "../record/event.ts";
import type { WorkItemStatus } from "../record/work-items.ts";

// The fields more than one address checks.

export const WORK_ITEM_KINDS = [
	"feature",
	"defect",
	"task",
] as const satisfies readonly WorkItemKind[];

export const WORK_ITEM_STATUSES = [
	"open",
	"started",
	"done",
] as const satisfies readonly WorkItemStatus[];

export const projectKey = z
	.string()
	.regex(
		/^[A-Z][A-Z0-9]{1,9}$/,
		"a key is 2 to 10 capital letters and digits, starting with a letter",
	);

export const sessionNumber = z.int().positive();

// As it comes in an address or a query: text.
export const sessionNumberText = z.coerce.number().pipe(sessionNumber);

export const workItemId = z.string().min(1);

export const workItemKind = z.enum(WORK_ITEM_KINDS);

export const workItemStatus = z.enum(WORK_ITEM_STATUSES);

// The id of the work item that caused a defect, or the word "unknown". The
// record judges which.
export const cause = z.string().min(1);

export const text = z.string().min(1);

export const instant = z.iso
	.datetime({ offset: true })
	.transform((isoText) => Temporal.Instant.from(isoText));
