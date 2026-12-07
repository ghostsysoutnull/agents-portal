import type {
	BriefingRetrospectiveAnswer,
	RetrospectiveDueAnswer,
} from "./answers.ts";
import {
	writeDueAfterFinish,
	writeRetrospectiveInBriefing,
} from "./retrospective-text.ts";

// The lines that tell an agent of a retrospective, in the text of finish and
// of the briefing. Left out until AP-129 runs this build's first
// retrospective, as the human chose.
export type RetrospectiveLines = {
	writeAfterFinish(due: RetrospectiveDueAnswer | undefined): readonly string[];
	writeInBriefing(
		retrospective: BriefingRetrospectiveAnswer | undefined,
	): readonly string[];
};

export const RETROSPECTIVE_LINES_WRITTEN: RetrospectiveLines = {
	writeAfterFinish: writeDueAfterFinish,
	writeInBriefing: writeRetrospectiveInBriefing,
};

export const RETROSPECTIVE_LINES_LEFT_OUT: RetrospectiveLines = {
	writeAfterFinish: () => [],
	writeInBriefing: () => [],
};
