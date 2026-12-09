import type { GroupField } from "./groupings.ts";

// A slice or an epic as a refusal names it, such as "slice 3".
export type GroupInLine = {
	readonly field: GroupField;
	readonly number: number;
};

export function groupText({ field, number }: GroupInLine): string {
	return `${field} ${number}`;
}

// Such as "Slice 3", at the start of a line.
export function groupTextFirst(group: GroupInLine): string {
	const text = groupText(group);
	return `${text[0]?.toUpperCase()}${text.slice(1)}`;
}
