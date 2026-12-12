import type { ProjectOnTimelineAnswer } from "./all-projects-activity-answer.ts";

// Something made for each project of the page of all projects, found by the
// project's key. The address gives things only of the projects it lists, so
// a key it does not list is a fault of the portal.
export class ByProject<Thing> {
	readonly #byKey: ReadonlyMap<string, Thing>;

	constructor(
		projects: readonly ProjectOnTimelineAnswer[],
		thingOf: (project: ProjectOnTimelineAnswer) => Thing,
	) {
		this.#byKey = new Map(
			projects.map((project) => [project.key, thingOf(project)]),
		);
	}

	get(key: string): Thing {
		const thing = this.#byKey.get(key);
		if (thing === undefined) {
			throw new Error(
				`The activity of all projects gives something of the project ${key}, which it does not list among its projects.`,
			);
		}
		return thing;
	}
}
