import { z } from "zod";
import { WORK_ITEM_KINDS } from "../record/event.ts";
import type { WorkItemStatus } from "../record/work-items.ts";

// The fields more than one address checks. A schema whose made sample, such
// as "text", does not fit carries an example, which the sample of what an
// address takes uses in its place.

export const WORK_ITEM_STATUSES = [
	"open",
	"started",
	"done",
	"archived",
] as const satisfies readonly WorkItemStatus[];

export const projectKey = z
	.string()
	.regex(
		/^[A-Z][A-Z0-9]{1,9}$/,
		"a key is 2 to 10 capital letters and digits, starting with a letter",
	)
	.meta({ examples: ["AP"] });

// A number in an address, such as a finding's or a slice's, as text.
export const WHOLE_NUMBER_FROM_ONE = /^[1-9][0-9]*$/;

export const sessionNumber = z.int().positive();

// What fits a name is the record's to judge.
export const sessionName = z.string();

export const questionNumber = z.int().positive();

export const sliceNumber = z.int().positive();

export const epicNumber = z.int().positive();

// As it comes in an address or a query: text.
export const sessionNumberText = z.coerce.number().pipe(sessionNumber);

export const workItemId = z.string().min(1);

export const workItemKind = z.enum(WORK_ITEM_KINDS);

export const workItemStatus = z.enum(WORK_ITEM_STATUSES);

// The id of the work item that caused a defect, or the word "unknown". The
// record judges which.
export const cause = z.string().min(1);

export const text = z.string().min(1);

// The search splits a text into words at white space, so a text has a word
// when it has a character that is not white space.
export const searchText = z
	.string()
	.regex(/\S/, "a search text has at least one word");

export const title = text.regex(
	/^[^\r\n]*$/,
	"a title is one line: write it without a line break",
);

// Kept as it is given: the portal does not look at the disk for it.
export const folder = z
	.string()
	.regex(
		/^\/[^\r\n]*$/,
		"a folder is a whole path that starts with /, on one line",
	)
	.regex(/^[^\0]*$/, "a folder has no NUL character")
	.meta({ examples: ["/home/me/project"] });

export const COMMIT_ID_EXAMPLE = "4f2a9c1e8b7d6a5f3e2c1b0a9f8e7d6c5b4a3f2e";

export const commitId = z
	.string()
	.regex(
		/^[0-9a-f]{40}$/,
		"a commit's id is 40 characters, each a digit or a letter from a to f",
	)
	.meta({ examples: [COMMIT_ID_EXAMPLE] });

export const instant = z.iso
	.datetime({ offset: true })
	.transform((isoText) => Temporal.Instant.from(isoText));
