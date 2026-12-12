// The parts of a help doc, by the rules of the design's "The shape of a help
// doc". Each is plain data: no HTML, and no word of it read for a link yet.

export type HelpBlock =
	| { readonly kind: "code"; readonly lines: readonly string[] }
	| {
			readonly kind: "table";
			readonly headings: readonly string[];
			readonly rows: readonly (readonly string[])[];
	  }
	| { readonly kind: "list"; readonly entries: readonly string[] }
	| { readonly kind: "paragraph"; readonly text: string };

// A panel: the heading's words, and the blocks up to the next heading.
export type HelpPanel = {
	readonly heading: string;
	readonly blocks: readonly HelpBlock[];
};

// A doc cut at its headings: the blocks before the first one, then the panels.
export type HelpDoc = {
	readonly above: readonly HelpBlock[];
	readonly panels: readonly HelpPanel[];
};

// A heading is a cut between panels, no block of one.
type Heading = { readonly kind: "heading"; readonly text: string };

type Segment =
	| { readonly kind: "code"; readonly lines: readonly string[] }
	| { readonly kind: "text"; readonly lines: readonly string[] };

const TITLE_LINE_START = "# ";
const HEADING_START = "## ";
const CODE_FENCE = "```";
const BAR = "|";
const ENTRY_START = "- ";
const LINE_BREAK = /\r?\n/;

// The doc without its first line, when that line is the title, cut into
// blocks and panels.
export function docOf(text: string): HelpDoc {
	const lines = text.split(LINE_BREAK);
	const body = lines[0]?.startsWith(TITLE_LINE_START) ? lines.slice(1) : lines;
	return cutAtHeadings(segmentsOf(body).flatMap(partsOfSegment));
}

// A block of code is found first, before the doc is cut at its blank lines.
// One that is not closed runs to the end of the doc.
function segmentsOf(lines: readonly string[]): readonly Segment[] {
	const segments: Segment[] = [];
	let at = 0;
	while (at < lines.length) {
		const fence = lines.indexOf(CODE_FENCE, at);
		const textEnd = fence === -1 ? lines.length : fence;
		segments.push({ kind: "text", lines: lines.slice(at, textEnd) });
		if (fence === -1) {
			break;
		}
		const closing = lines.indexOf(CODE_FENCE, fence + 1);
		const codeEnd = closing === -1 ? lines.length : closing;
		segments.push({ kind: "code", lines: lines.slice(fence + 1, codeEnd) });
		at = codeEnd + 1;
	}
	return segments;
}

function partsOfSegment(segment: Segment): readonly (HelpBlock | Heading)[] {
	return segment.kind === "code" ? [segment] : partsOfText(segment.lines);
}

// Lines that stand together, with a blank line or a heading at each side, are
// a block.
function partsOfText(
	lines: readonly string[],
): readonly (HelpBlock | Heading)[] {
	const parts: (HelpBlock | Heading)[] = [];
	let standing: string[] = [];
	const endStanding = () => {
		if (standing.length > 0) {
			parts.push(blockOfLines(standing));
		}
		standing = [];
	};
	for (const line of lines) {
		if (line.startsWith(HEADING_START)) {
			endStanding();
			parts.push({ kind: "heading", text: line.slice(HEADING_START.length) });
		} else if (line.trim() === "") {
			endStanding();
		} else {
			standing.push(line);
		}
	}
	endStanding();
	return parts;
}

function cutAtHeadings(parts: readonly (HelpBlock | Heading)[]): HelpDoc {
	const above: HelpBlock[] = [];
	const panels: { heading: string; blocks: HelpBlock[] }[] = [];
	for (const part of parts) {
		const open = panels[panels.length - 1];
		if (part.kind === "heading") {
			panels.push({ heading: part.text, blocks: [] });
		} else {
			(open === undefined ? above : open.blocks).push(part);
		}
	}
	return { above, panels };
}

function blockOfLines(lines: readonly string[]): HelpBlock {
	if (lines.every((line) => line.startsWith(BAR))) {
		return tableOf(lines);
	}
	if (lines[0]?.startsWith(ENTRY_START)) {
		return { kind: "list", entries: entriesOf(lines) };
	}
	return { kind: "paragraph", text: lines.join(" ") };
}

// The second line, of bars, dashes and spaces, is left out.
function tableOf(lines: readonly string[]): HelpBlock {
	const [headingLine = "", , ...rowLines] = lines;
	return {
		kind: "table",
		headings: cellsOf(headingLine),
		rows: rowLines.map(cellsOf),
	};
}

function cellsOf(line: string): readonly string[] {
	const inside = line.slice(BAR.length);
	const withoutLastBar = inside.endsWith(BAR) ? inside.slice(0, -1) : inside;
	return withoutLastBar.split(BAR).map((cell) => cell.trim());
}

// A line that is not the start of an entry goes on with the entry before it.
function entriesOf(lines: readonly string[]): readonly string[] {
	const entries: string[] = [];
	for (const line of lines) {
		if (line.startsWith(ENTRY_START)) {
			entries.push(line.slice(ENTRY_START.length));
		} else {
			entries[entries.length - 1] += ` ${line.trim()}`;
		}
	}
	return entries;
}
