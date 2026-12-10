import { PortalStoppingError } from "./portal-stopping-error.ts";
import { ScriptGroup } from "./script-group.ts";

// How long a script's group has, after SIGTERM, before SIGKILL: at its limit,
// and when the portal stops.
export const SCRIPT_STOP_GRACE = Temporal.Duration.from({ seconds: 5 });

// The groups of the scripts the portal runs now, which it stops when it
// stops itself. Once it is stopping, no script starts.
export class RunningScripts {
	readonly #groups = new Set<ScriptGroup>();
	readonly #grace: Temporal.Duration;
	#isStopping = false;

	constructor(grace: Temporal.Duration) {
		this.#grace = grace;
	}

	requireNotStopping(): void {
		if (this.#isStopping) {
			throw new PortalStoppingError();
		}
	}

	// The group a script that was started leads, kept until it is forgotten.
	track(processId: number): ScriptGroup {
		const group = new ScriptGroup(processId, this.#grace);
		this.#groups.add(group);
		return group;
	}

	forget(group: ScriptGroup): void {
		this.#groups.delete(group);
	}

	// Done once every group has ended; at once with none.
	async stopAll(): Promise<void> {
		this.#isStopping = true;
		await Promise.all([...this.#groups].map((group) => group.stop()));
	}
}
