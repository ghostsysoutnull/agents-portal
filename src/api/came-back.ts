import type { Context } from "hono";
import type { SignOfLife, SignsOfLife } from "../record/signs-of-life.ts";
import type { PortalEnv } from "./portal-env.ts";

// What a session taken for dead is told: the work item it held, if any, and
// whether it got the claim back. Empty when it held nothing.
export type CameBack = {
	readonly item?: string;
	readonly regained?: boolean;
};

// Goes first on every call that names a session, so that a dead session gets
// its claim back before the call acts, and is told so even when it is refused.
export function recordSignOfLife(
	context: Context<PortalEnv>,
	signsOfLife: SignsOfLife,
	signOfLife: SignOfLife,
): void {
	context.set("session", signOfLife.session);
	const answer = signsOfLife.record(signOfLife);
	if (answer.cameBack) {
		const { cameBack: _cameBack, ...held } = answer;
		context.set("cameBack", held);
	}
}

// The answer to a call that was done.
export function answer(context: Context<PortalEnv>, body: object): Response {
	return context.json(withCameBack(context, body));
}

export function withCameBack(
	context: Context<PortalEnv>,
	body: object,
): object {
	const cameBack = context.get("cameBack");
	return cameBack === undefined ? body : { ...body, cameBack };
}
