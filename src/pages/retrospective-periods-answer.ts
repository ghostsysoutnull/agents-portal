// What GET /projects/{project}/retrospectives/periods answers, as the Quality
// page reads it. Counts and sums, never a rate: the page divides.

export type SuggestionCountsAnswer = {
	readonly made: number;
	readonly inEffect: number;
	readonly helped: number;
	readonly withdrawn: number;
};

// The money and the working time of its work item, both absent when it has no
// usage.
export type PeriodRetrospectiveAnswer = {
	readonly number: number;
	readonly item: string;
	readonly costUsd?: number;
	readonly workingMs?: number;
	readonly suggestions: SuggestionCountsAnswer;
};

// The money and the working time are those of the `withUsage` work items that
// have usage. `retrospective` is absent for the work before the first one.
export type RetrospectivePeriodAnswer = {
	readonly workItems: number;
	readonly withUsage: number;
	readonly costUsd: number;
	readonly workingMs: number;
	readonly faultsCaught: number;
	readonly faultsByHuman: number;
	readonly defectsCaused: number;
	readonly retrospective?: PeriodRetrospectiveAnswer;
};

export type RetrospectivePeriodsAnswer = {
	readonly periods: readonly RetrospectivePeriodAnswer[];
};
