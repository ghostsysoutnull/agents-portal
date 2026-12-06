import { type Html, html } from "./html.ts";
import { workItemLink } from "./work-item-link.ts";

// A line of a commit's message, with each of the given work items linked
// wherever its id stands in it. Everything else of the line is text.
export function messageWithLinks(
	project: string,
	message: string,
	items: readonly string[],
): Html {
	// With the id captured, split keeps each id found, at the odd places.
	const pieces = message.split(idsOf(project));
	return html`${pieces.map((piece, index) =>
		index % 2 === 1 && items.includes(piece)
			? workItemLink(project, piece)
			: piece,
	)}`;
}

// The record's rule of where an id stands, written again, since the pages read
// nothing of the record: the project's key, a hyphen and a number that does
// not start with 0, with no letter, digit or hyphen directly before it and no
// letter or digit directly after it. A key is capital letters and digits.
function idsOf(project: string): RegExp {
	return new RegExp(`((?<![A-Za-z0-9-])${project}-[1-9][0-9]*(?![A-Za-z0-9]))`);
}
