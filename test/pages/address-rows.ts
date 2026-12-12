import assert from "node:assert/strict";
import { Html, plainTextOf } from "../../src/pages/html.ts";

// Reading the rows of the page of pages and API, as a test of its folds does.

export function textOf(markup: string): string {
	return plainTextOf(new Html(markup)).trim();
}

// The text of an attribute as the browser reads it.
export function unescaped(value: string): string {
	return value
		.replaceAll("&quot;", '"')
		.replaceAll("&#39;", "'")
		.replaceAll("&lt;", "<")
		.replaceAll("&gt;", ">")
		.replaceAll("&amp;", "&");
}

const ROW_START = '<tr><td class="method-cell">';

// The end of a panel's table: the tables in a fold end on the same line.
const TABLE_END = "</tbody>\n</table>";

// Each row of an address, up to the next row or the end of its table.
function addressRowsOf(page: string): string[] {
	return page
		.split(ROW_START)
		.slice(1)
		.map((rest) => `${ROW_START}${rest.split(TABLE_END)[0]}`);
}

// The row of the address with the given method and address as written.
export function rowOf(page: string, method: string, written: string): string {
	const row = addressRowsOf(page).find(
		(candidate) =>
			candidate.includes(`method">${method}</span>`) &&
			textOf(
				/<td>(?:<a class="address"[^>]*>)?<code[^>]*>(.*?)<\/code>/.exec(
					candidate,
				)?.[1] ?? "",
			) === written,
	);
	assert.ok(row, `the page has a row for ${method} ${written}`);
	return row;
}

// The fold of a row, from its summary to its end.
export function foldOf(row: string): string {
	const fold = /<details class="takes">[\s\S]*?<\/details>/.exec(row)?.[0];
	assert.ok(fold, "the row has a fold");
	return fold;
}

export function tipOf(fold: string): string | undefined {
	const tip = /<summary title="([^"]*)">/.exec(fold)?.[1];
	return tip === undefined ? undefined : unescaped(tip);
}

// What each button that copies holds, by its label: its data as written.
export function buttonsOf(
	markup: string,
): Record<string, Record<string, string>> {
	const buttons = [
		...markup.matchAll(
			/<button type="button" class="copy"([^>]*)>([^<]*)<\/button>/g,
		),
	];
	return Object.fromEntries(
		buttons.map(([, attributes, label]) => [
			label,
			Object.fromEntries(
				[...(attributes ?? "").matchAll(/ (data-copy-[a-z]+)="([^"]*)"/g)].map(
					([, name, value]) => [name, unescaped(value ?? "")],
				),
			),
		]),
	);
}
