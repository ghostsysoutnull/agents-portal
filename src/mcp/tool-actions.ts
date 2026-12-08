import { RefusalError } from "./refusal-error.ts";

// The action a tool call names, of a tool that takes the name of an action.
// One that is not known is refused before any call of the API, with the list
// of the tool's actions.
export function getActionNamed<Action>(
	actions: ReadonlyMap<string, Action>,
	name: string,
): Action {
	const action = actions.get(name);
	if (action === undefined) {
		throw new RefusalError({
			refusal: `No action "${name}": the actions are ${listActions(actions)}.`,
		});
	}
	return action;
}

// Such as: start, read, kind and sort.
function listActions(actions: ReadonlyMap<string, unknown>): string {
	const names = [...actions.keys()];
	return `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}
