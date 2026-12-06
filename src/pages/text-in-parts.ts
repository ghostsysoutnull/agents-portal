import { type Html, html } from "./html.ts";
import { joinedHtml } from "./joined-html.ts";
import { isBlank, type LineWriters, linesText } from "./text-lines.ts";

// The labels of the texts doc, matched as they are written there.
export const ITEM_LABELS = [
	"You get",
	"Includes",
	"Before it",
	"Left out",
	"More",
	"Seen",
	"Expected",
	"Not known",
	"Done",
	"Checked",
	"Design",
	"Done so far",
	"Next",
	"Watch out",
] as const;

// The labels of a slice's description. "Done when" is not an item's label: a
// work item's is "Done".
export const SLICE_LABELS = [
	"You get",
	"Done when",
	"Left out",
	"More",
] as const;

// The labels of an epic's description: a slice's "Done when" is "Goals".
export const EPIC_LABELS = ["You get", "Goals", "More"] as const;

const QUIET_LABEL = "More";
const LABEL_END = ":";
const AFTER_LABEL = ": ";
const SUBJECT_END = ": ";
const LONGEST_SUBJECT = 30;
const CODE_SPAN = /`([^`]*)`/g;

const TEXT_LINES: LineWriters = { entry: entryText, paragraph: withCode };

// A description, a closing note or a note, shown in the shape the texts doc
// gives it: the first block whole, then each labelled block as a part under
// its label. Nothing else is read as a form, and everything is escaped.
// The labels are the item's, unless given.
export function textInParts(
	text: string,
	labels: readonly string[] = ITEM_LABELS,
): Html {
	const [firstBlock = [], ...later] = blocksOf(text);
	return html`${firstBlockOf(firstBlock)}${later.map((block) => laterBlock(block, labels))}`;
}

// Parted at each run of blank lines, with none at the start or the end. White
// space at the end of a line, such as the \r of a Windows line end, is not
// part of it.
function blocksOf(text: string): string[][] {
	const blocks: string[][] = [];
	let block: string[] = [];
	for (const line of text.split("\n").map((untrimmed) => untrimmed.trimEnd())) {
		if (!isBlank(line)) {
			block.push(line);
			continue;
		}
		if (block.length > 0) {
			blocks.push(block);
		}
		block = [];
	}
	return block.length > 0 ? [...blocks, block] : blocks;
}

// Each of its lines on a line of its own; a line that starts with "- " stays
// as it is.
function firstBlockOf(lines: readonly string[]): Html {
	if (lines.length === 0) {
		return html``;
	}
	return html`<p class="first-block">${joinedHtml(lines.map(withCode), html`<br>`)}</p>\n`;
}

function laterBlock(lines: readonly string[], labels: readonly string[]): Html {
	const [first = "", ...rest] = lines;
	const label = labelOf(first, labels);
	if (label === undefined) {
		return linesText(lines, TEXT_LINES);
	}
	const partClass = label === QUIET_LABEL ? "part quiet" : "part";
	return html`<div class="${partClass}"><div class="part-label">${label}</div>
${afterLabel(first.slice(label.length + AFTER_LABEL.length))}${linesText(rest, TEXT_LINES)}</div>\n`;
}

// A label and a colon, which ends the line or has a space after it.
function labelOf(line: string, labels: readonly string[]): string | undefined {
	return labels.find(
		(label) =>
			line === `${label}${LABEL_END}` ||
			line.startsWith(`${label}${AFTER_LABEL}`),
	);
}

// What stands on the label's line after its colon and its space.
function afterLabel(text: string): Html {
	return isBlank(text) ? html`` : html`<p>${withCode(text)}</p>\n`;
}

// An entry's subject is what stands before its first ": ", when that is short
// and holds no full stop. The subject and the rest are read for code apart.
function entryText(entry: string): Html {
	const subjectEnd = entry.indexOf(SUBJECT_END);
	const subject = entry.slice(0, subjectEnd);
	if (
		subjectEnd === -1 ||
		subject.length > LONGEST_SUBJECT ||
		subject.includes(".")
	) {
		return withCode(entry);
	}
	const rest = entry.slice(subjectEnd + SUBJECT_END.length);
	return html`<strong>${withCode(subject)}:</strong> ${withCode(rest)}`;
}

// What stands between two backticks, paired from the left, is code when it is
// at least one character. An empty pair and a backtick with no partner stay as
// they are.
function withCode(line: string): Html {
	const pieces: Html[] = [];
	let shownTo = 0;
	for (const match of line.matchAll(CODE_SPAN)) {
		const [pair, code = ""] = match;
		if (code === "") {
			continue;
		}
		pieces.push(html`${line.slice(shownTo, match.index)}<code>${code}</code>`);
		shownTo = match.index + pair.length;
	}
	return html`${pieces}${line.slice(shownTo)}`;
}
