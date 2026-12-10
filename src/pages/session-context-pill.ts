import { type Html, html } from "./html.ts";
import { countText } from "./tokens-figure.ts";

// How full a session's context is, as the answers carry it.
export type ContextAnswer = {
	readonly tokens?: number;
	readonly share?: number;
};

const TOKENS_PER_THOUSAND = 1000;
const SHARE_EXPLAINED =
	"The share is Claude Code's, of what the context holds before it is compacted.";
const SHARE_NOT_SENT =
	"No share was sent: the status line script of this machine does not send it.";

// "ctx 91%" with a share, else "ctx 362k" with tokens in thousands, and the
// tokens as they are under 1,000. The words under the pointer say the rest.
export function contextPill({ tokens, share }: ContextAnswer): Html {
	return html`<span class="mark grey ctx" title="${titleOf({ tokens, share })}">${pillText({ tokens, share })}</span>`;
}

function pillText({ tokens, share }: ContextAnswer): string {
	if (share !== undefined) {
		return `ctx ${share}%`;
	}
	if (tokens === undefined) {
		return "ctx";
	}
	return tokens < TOKENS_PER_THOUSAND
		? `ctx ${tokens}`
		: `ctx ${Math.round(tokens / TOKENS_PER_THOUSAND)}k`;
}

function titleOf({ tokens, share }: ContextAnswer): string {
	const explained = share === undefined ? SHARE_NOT_SENT : SHARE_EXPLAINED;
	if (tokens === undefined) {
		return explained;
	}
	return `${countText(tokens)} tokens in its context. ${explained}`;
}
