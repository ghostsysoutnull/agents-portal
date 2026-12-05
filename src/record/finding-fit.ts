import { FindingDoesNotFitError } from "./finding-does-not-fit-error.ts";
import type { NewFinding } from "./findings.ts";

// The rules of what fits a finding: the limits of its fields, its one
// outcome, and a run only beside a sub-agent.

const NAME_LIMIT = 100;
const RUN_LIMIT = 100;
const TEXT_LIMIT = 500;

// The sides that are not a sub-agent, and so have no run.
const SIDES_WITHOUT_RUN: readonly string[] = ["human", "main"];

// Answers what is wrong with a field's value, or undefined when nothing is.
type ProblemFinder = (value: string) => string | undefined;

const findEmpty: ProblemFinder = (value) =>
	value.length === 0 ? "it is empty" : undefined;

function findTooLong(limit: number): ProblemFinder {
	return (value) =>
		value.length > limit
			? `it is ${value.length} characters long and the limit is ${limit}`
			: undefined;
}

const findLineBreak: ProblemFinder = (value) =>
	/[\r\n]/.test(value) ? "it has a line break" : undefined;

const findSpaceAtEdge: ProblemFinder = (value) =>
	/^\s|\s$/.test(value) ? "it starts or ends with a space" : undefined;

const NAME_PROBLEMS = [
	findEmpty,
	findTooLong(NAME_LIMIT),
	findLineBreak,
	findSpaceAtEdge,
];

// The fields that hold text.
type TextField = Exclude<keyof NewFinding, "item" | "rejected">;

const PROBLEMS_OF_FIELD: ReadonlyArray<
	readonly [TextField, readonly ProblemFinder[]]
> = [
	["foundBy", NAME_PROBLEMS],
	["countsAgainst", NAME_PROBLEMS],
	["foundByRun", [findEmpty, findTooLong(RUN_LIMIT)]],
	["countsAgainstRun", [findEmpty, findTooLong(RUN_LIMIT)]],
	["text", [findEmpty, findTooLong(TEXT_LIMIT), findLineBreak]],
];

export function requireFindingFits(finding: NewFinding): void {
	for (const [field, problemFinders] of PROBLEMS_OF_FIELD) {
		requireFieldFits(field, finding[field], problemFinders);
	}
	requireOneOutcome(finding);
	requireRunBesideSubAgent("foundByRun", finding.foundByRun, finding.foundBy);
	requireRunBesideSubAgent(
		"countsAgainstRun",
		finding.countsAgainstRun,
		finding.countsAgainst,
	);
}

function requireFieldFits(
	field: string,
	value: string | undefined,
	problemFinders: readonly ProblemFinder[],
): void {
	if (value === undefined) {
		return;
	}
	for (const findProblem of problemFinders) {
		const problem = findProblem(value);
		if (problem !== undefined) {
			throw new FindingDoesNotFitError(field, problem);
		}
	}
}

function requireOneOutcome({ countsAgainst, rejected }: NewFinding): void {
	const isRejected = rejected === true;
	if (countsAgainst !== undefined && isRejected) {
		throw new FindingDoesNotFitError(
			"countsAgainst",
			"a rejected finding counts against nobody, so give countsAgainst or rejected, not both",
		);
	}
	if (countsAgainst === undefined && !isRejected) {
		throw new FindingDoesNotFitError(
			"countsAgainst",
			"a fault counts against someone, so give countsAgainst, or rejected for a finding that is not real",
		);
	}
}

// A side is undefined only for a finding that is rejected.
function requireRunBesideSubAgent(
	field: string,
	run: string | undefined,
	side: string | undefined,
): void {
	if (run === undefined) {
		return;
	}
	if (side === undefined) {
		throw new FindingDoesNotFitError(
			field,
			"a rejected finding counts against nobody, so it names no run",
		);
	}
	if (SIDES_WITHOUT_RUN.includes(side)) {
		throw new FindingDoesNotFitError(
			field,
			`only a sub-agent has a run, and ${side} is not one`,
		);
	}
}
