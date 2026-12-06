import type { ModelRequestDetails, ToolRunDetails } from "./event.ts";
import type { Stretch } from "./stretches.ts";

// What a report describes was under way for its duration, up to the moment
// the report was made. Each report's stretch is read from its text once, and
// kept by the number of the report's event: an array of those, with holes
// where another project's event stands, takes less room than a map.
export class ReportStretches {
	readonly #bySequence: (Stretch | undefined)[] = [];

	of(sequence: number, details: ModelRequestDetails | ToolRunDetails): Stretch {
		let stretch = this.#bySequence[sequence];
		if (stretch === undefined) {
			const madeAt = Temporal.Instant.from(details.madeAt);
			stretch = {
				from: madeAt.subtract({ milliseconds: details.durationMs }),
				to: madeAt,
			};
			this.#bySequence[sequence] = stretch;
		}
		return stretch;
	}
}
