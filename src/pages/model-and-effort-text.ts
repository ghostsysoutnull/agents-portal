// Such as "claude-opus-5-5, medium", or "claude-opus-5-5" with no effort.
export function modelAndEffortText(model: string, effort?: string): string {
	return effort === undefined ? model : `${model}, ${effort}`;
}
