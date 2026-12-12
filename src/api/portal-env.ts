import type { Context } from "hono";
import type { CameBack } from "./came-back.ts";
import type { NamedInput } from "./named-input.ts";

export type PortalEnv = {
	Variables: {
		cameBack: CameBack | undefined;
		// The session the call names, for the line the portal logs.
		session: number | undefined;
		// Set by a write that recorded nothing and is not to be logged.
		isNothingRecorded: boolean | undefined;
		// Set by the step at an address's route that names what it checks.
		namedInput: NamedInput | undefined;
	};
};

// What a call carries in its address, by where it is made.
export type ProjectContext = Context<PortalEnv, "/projects/:project">;
export type WorkItemContext = Context<
	PortalEnv,
	"/projects/:project/items/:item"
>;
export type WorktreeContext = Context<
	PortalEnv,
	"/projects/:project/worktrees/:name"
>;
export type SessionContext = Context<
	PortalEnv,
	"/projects/:project/sessions/:session"
>;
