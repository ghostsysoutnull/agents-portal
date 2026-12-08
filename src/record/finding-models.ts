import type { RecordedEvent } from "./event.ts";
import { type Finding, findingsIn } from "./findings.ts";
import { isBefore } from "./is-before.ts";
import {
	chooseModelAndEffort,
	isMixed,
	type ModelAndEffort,
} from "./model-choice.ts";
import { projectKeyOf } from "./project-key-of.ts";
import type { ProjectReadings } from "./project-readings.ts";
import type { Run, UsageEntry } from "./runs.ts";
import type { WorkReading } from "./work-reading.ts";

// The name the main agent of a session goes by on a finding's side.
const MAIN_AGENT = "main";

// The fields of one side of a finding, when the side has a model. Mixed is
// there only as true.
type SideFields<Prefix extends string> = {
	readonly [Key in `${Prefix}Model` | `${Prefix}Effort`]?: string;
} & { readonly [Key in `${Prefix}Mixed`]?: true };

// The model fields of both sides of a finding.
type ModelFields = SideFields<"foundBy"> & SideFields<"countsAgainst">;

export type ModelsOfFinding = { readonly number: number } & ModelFields;

export type FindingWithModels = Finding & ModelFields;

// Who is on a side of a finding, the run it names, and when the finding was
// recorded.
type Side = {
	readonly name?: string;
	readonly run?: string;
	readonly at: Temporal.Instant;
};

type SideModel = ModelAndEffort & { readonly mixed?: true };

// Works out the model and effort of who found each finding of a work item and
// of whose work it counts against, from the log, read once.
export class FindingModels {
	readonly #readings: ProjectReadings;

	constructor(readings: ProjectReadings) {
		this.#readings = readings;
	}

	// Oldest first, without the withdrawn findings.
	getOfWorkItem(item: string): readonly ModelsOfFinding[] {
		return this.#read(item).map(({ finding, models }) => ({
			number: finding.number,
			...models,
		}));
	}

	// The same findings whole, each with its model fields.
	getFindingsOfWorkItem(item: string): readonly FindingWithModels[] {
		return this.#read(item).map(({ finding, models }) => ({
			...finding,
			...models,
		}));
	}

	#read(item: string): FindingAndModels[] {
		const work = this.#readings.readWork(projectKeyOf(item));
		return findingsAndModelsOf(work, item);
	}
}

export type FindingAndModels = {
	readonly finding: Finding;
	readonly models: ModelFields;
};

// None of it is cut to a period: each side reads all the usage on the work
// item that it may.
export function findingsAndModelsOf(
	{ events, runs }: WorkReading,
	item: string,
): FindingAndModels[] {
	return findingsAndModelsOnItem(events, runsOnlyOnItem(runs, item), item);
}

// The runs, each with only its usage on the work item.
export function runsOnlyOnItem(runs: readonly Run[], item: string): Run[] {
	return runs.map((run) => ({
		...run,
		usage: run.usage.filter((entry) => entry.item === item),
	}));
}

// For runs that already hold only their usage on the work item.
export function findingsAndModelsOnItem(
	events: readonly RecordedEvent[],
	runsOnItem: readonly Run[],
	item: string,
): FindingAndModels[] {
	return findingsIn(events, item).map((finding) => ({
		finding,
		models: modelsOfFinding(finding, runsOnItem),
	}));
}

// For runs that already hold only their usage on the finding's work item.
export function modelsOfFinding(
	finding: Finding,
	runsOnItem: readonly Run[],
): ModelFields {
	return {
		...sideFields("foundBy", modelOf(foundBySide(finding), runsOnItem)),
		...sideFields(
			"countsAgainst",
			modelOf(countsAgainstSide(finding), runsOnItem),
		),
	};
}

function foundBySide({ foundBy, foundByRun, at }: Finding): Side {
	return { name: foundBy, run: foundByRun, at };
}

// A rejected finding and a finding for later count against nobody.
function countsAgainstSide(finding: Finding): Side {
	const { countsAgainst, countsAgainstRun, at } = finding;
	return { name: countsAgainst, run: countsAgainstRun, at };
}

// A named run is never mixed: the small requests Claude Code makes on another
// model inside it do not count. The human, and a sub-agent's side that names
// no run, have no model.
function modelOf(side: Side, runs: readonly Run[]): SideModel {
	if (side.run !== undefined) {
		return chooseModelAndEffort(usageOfRun(runs, side.run));
	}
	if (side.name === MAIN_AGENT) {
		return mainModelOf(mainUsageBefore(runs, side.at));
	}
	return {};
}

function mainModelOf(usage: readonly UsageEntry[]): SideModel {
	return {
		...chooseModelAndEffort(usage),
		...(isMixed(usage) ? { mixed: true } : {}),
	};
}

// Of every session that has a run of the id.
function usageOfRun(runs: readonly Run[], subAgentId: string): UsageEntry[] {
	return runs
		.filter((run) => run.subAgentId === subAgentId)
		.flatMap((run) => run.usage);
}

// What is spent after a fault was found does not choose the model. A request
// made at the very time of the finding counts as after it.
function mainUsageBefore(
	runs: readonly Run[],
	time: Temporal.Instant,
): UsageEntry[] {
	return runs
		.filter((run) => run.subAgentId === undefined)
		.flatMap((run) => run.usage)
		.filter((entry) => isBefore(entry.madeAt, time));
}

function sideFields<Prefix extends string>(
	prefix: Prefix,
	{ model, effort, mixed }: SideModel,
): SideFields<Prefix> {
	// The keys are made from the prefix, which TypeScript cannot follow.
	return {
		...(model === undefined ? {} : { [`${prefix}Model`]: model }),
		...(effort === undefined ? {} : { [`${prefix}Effort`]: effort }),
		...(mixed === undefined ? {} : { [`${prefix}Mixed`]: mixed }),
	} as SideFields<Prefix>;
}
