// The name of a run as its mark reads: "main" for the main agent's run, and
// for a sub-agent's its type, or "sub-agent" while the type is not known.
export function runName({
	subAgentId,
	subAgentType,
}: {
	readonly subAgentId?: string;
	readonly subAgentType?: string;
}): string {
	if (subAgentId === undefined) {
		return "main";
	}
	return subAgentType ?? "sub-agent";
}
