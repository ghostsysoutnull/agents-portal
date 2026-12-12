import { type Logger, messageOf } from "../logging/logger.ts";
import type { RouteTakes } from "./route-takes.ts";
import { SampleAnswers } from "./sample-answers.ts";
import type { SamplePortalMaker } from "./sample-portal.ts";
import { SampleRunTooLongError } from "./sample-run-too-long-error.ts";
import { scenarioCalls } from "./scenario.ts";
import type { ScenarioRoutes } from "./scenario-routes.ts";
import { ScenarioRun } from "./scenario-run.ts";

// How long the run of the scenario may take before it has failed as a whole.
export const SAMPLE_RUN_LIMIT = Temporal.Duration.from({ seconds: 10 });

// Where GET /addresses finds the sample and the answer of each address.
export type SampleAnswersSource = {
	answersFor(routeTakes: RouteTakes): Promise<SampleAnswers>;
};

// The tests' portal, and the sample portal itself, run no scenario.
export const NO_SAMPLE_ANSWERS: SampleAnswersSource = {
	answersFor: async () => SampleAnswers.none(),
};

// What makes the sample portal, and how long the run on it may take.
export type SampleRunSetup = {
	readonly makePortal: SamplePortalMaker;
	readonly limit: Temporal.Duration;
};

export type KeptSampleAnswersSetup = SampleRunSetup & {
	readonly routes: ScenarioRoutes;
	readonly logger: Logger;
};

// Makes the sample portal at the first answer of GET /addresses, runs the
// scenario on it once, and keeps what it answered: two first answers at the
// same moment share the one run. A run that fails as a whole logs one line,
// leaves every address without an answer, and is not tried again.
export class KeptSampleAnswers implements SampleAnswersSource {
	readonly #setup: KeptSampleAnswersSetup;
	#answers: Promise<SampleAnswers> | undefined;

	constructor(setup: KeptSampleAnswersSetup) {
		this.#setup = setup;
	}

	answersFor(routeTakes: RouteTakes): Promise<SampleAnswers> {
		this.#answers ??= this.#runOrNone(routeTakes);
		return this.#answers;
	}

	async #runOrNone(routeTakes: RouteTakes): Promise<SampleAnswers> {
		try {
			return await this.#runWithinLimit(routeTakes);
		} catch (error) {
			this.#setup.logger.log(failedRunLine(error));
			return SampleAnswers.none();
		}
	}

	// The sample portal is closed and let go once the run has ended, in any
	// way.
	async #runWithinLimit(routeTakes: RouteTakes): Promise<SampleAnswers> {
		const { makePortal, routes, limit } = this.#setup;
		const signal = AbortSignal.timeout(limit.total("milliseconds"));
		const portal = makePortal();
		try {
			const run = new ScenarioRun({ portal, routes, routeTakes });
			return await Promise.race([
				run.run(scenarioCalls(), signal),
				rejectedOnAbort(signal, limit),
			]);
		} finally {
			portal.close();
		}
	}
}

// The timer of AbortSignal.timeout does not keep the process alive.
function rejectedOnAbort(
	signal: AbortSignal,
	limit: Temporal.Duration,
): Promise<never> {
	return new Promise((_resolve, reject) => {
		signal.addEventListener(
			"abort",
			() => reject(new SampleRunTooLongError(limit)),
			{ once: true },
		);
	});
}

function failedRunLine(error: unknown): string {
	return `The sample answers of GET /api/addresses were not made, and no address has one until the portal starts again: ${messageOf(error)}`;
}
