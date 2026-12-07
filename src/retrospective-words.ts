// The words of a due retrospective, of the period since the last one and of a
// suggestion's figure, the same on the pages and in the agents' text. Counts
// are written with no thousands separated.

// The signs of a due retrospective: only those that hold are there. `since` is
// the number of the newest retrospective, absent when there is none.
export type DueSigns = {
	readonly finished?: number;
	readonly causes?: number;
	readonly since?: number;
};

// One figure after the point.
const TENTHS = 10;

// Such as "12 work items were finished and 1 defect got its cause since
// retrospective 3". Only the signs that hold are named.
export function dueSignsText({ finished, causes, since }: DueSigns): string {
	const signs = [
		...(finished === undefined ? [] : [`${finished} work items were finished`]),
		...(causes === undefined ? [] : [causesText(causes)]),
	];
	return `${signs.join(" and ")} ${sinceText(since)}`;
}

// Such as "since retrospective 3", or "since the project began" when there
// is no retrospective to count from.
export function sinceText(since: number | undefined): string {
	return since === undefined
		? "since the project began"
		: `since retrospective ${since}`;
}

function causesText(causes: number): string {
	return causes === 1
		? "1 defect got its cause"
		: `${causes} defects got their cause`;
}

// The findings for each work item, rounded to one figure after the point with
// halves rounded up: "2.0", never "2", and 1 finding on 4 work items "0.3".
export function rateText(findings: number, workItems: number): string {
	return (Math.round((findings * TENTHS) / workItems) / TENTHS).toFixed(1);
}
