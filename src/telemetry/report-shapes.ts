import { z } from "zod";
import type { Report } from "../record/reports.ts";

// A whole number may come as a number or as text, since OTLP allows both.
const WholeNumber = z.union([
	z.number().int().nonnegative(),
	z
		.string()
		.regex(/^\d+$/)
		.transform((text) => Number(text)),
]);

const MadeAt = z.iso
	.datetime({ offset: true })
	.transform((text) => Temporal.Instant.from(text));

const Made = { "session.id": z.string(), "event.timestamp": MadeAt };

type MadeAttributes = {
	readonly "session.id": string;
	readonly "event.timestamp": Temporal.Instant;
};

const ModelRequest = z
	.object({
		...Made,
		model: z.string(),
		effort: z.string().optional(),
		input_tokens: WholeNumber,
		output_tokens: WholeNumber,
		cache_read_tokens: WholeNumber,
		cache_creation_tokens: WholeNumber,
		cost_usd: z.number(),
		duration_ms: WholeNumber,
		agent_id: z.string().optional(),
		"agent.name": z.string().optional(),
	})
	.transform(
		(said): Report => ({
			kind: "model-request",
			...madeOf(said),
			model: said.model,
			...optional("effort", said.effort),
			inputTokens: said.input_tokens,
			outputTokens: said.output_tokens,
			cacheReadTokens: said.cache_read_tokens,
			cacheCreationTokens: said.cache_creation_tokens,
			costUsd: said.cost_usd,
			durationMs: said.duration_ms,
			...optional("subAgentId", said.agent_id),
			...optional("subAgentType", said["agent.name"]),
		}),
	);

const ToolRun = z
	.object({
		...Made,
		tool_name: z.string(),
		duration_ms: WholeNumber,
		tool_input_size_bytes: WholeNumber,
		tool_result_size_bytes: WholeNumber,
		agent_id: z.string().optional(),
	})
	.transform(
		(said): Report => ({
			kind: "tool-run",
			...madeOf(said),
			tool: said.tool_name,
			durationMs: said.duration_ms,
			inputBytes: said.tool_input_size_bytes,
			resultBytes: said.tool_result_size_bytes,
			...optional("subAgentId", said.agent_id),
		}),
	);

const SubAgentFinished = z
	.object({
		...Made,
		agent_id: z.string(),
		agent_type: z.string(),
		model: z.string(),
	})
	.transform(
		(said): Report => ({
			kind: "sub-agent-finished",
			...madeOf(said),
			subAgentId: said.agent_id,
			subAgentType: said.agent_type,
			model: said.model,
		}),
	);

// Claude Code sends this in place of the text of a prompt when it is not set
// to send the text.
const TEXT_NOT_SENT = "<REDACTED>";

// The openings of the prompts with which a session starts a turn by itself:
// at the end of a background task, and at a message of a sub-agent.
const SESSIONS_OWN_OPENINGS = ["<task-notification>", "<agent-message "];

// A session's own prompt does not fit, so it is dropped as any report that
// does not. The text is read as it comes, with nothing trimmed, and only to
// say whose the prompt is: nothing of it is kept.
const Prompt = z
	.object({
		...Made,
		prompt: z.string().refine((text) => !isSessionsOwn(text)),
	})
	.transform(
		(said): Report => ({
			kind: "prompt",
			...madeOf(said),
			from: said.prompt === TEXT_NOT_SENT ? "unknown" : "human",
		}),
	);

function isSessionsOwn(prompt: string): boolean {
	return SESSIONS_OWN_OPENINGS.some((opening) => prompt.startsWith(opening));
}

// The reports the portal takes, by the event.name Claude Code gives them. The
// shapes name only what the portal keeps, so every other attribute is dropped.
export const REPORT_SHAPE_OF_EVENT: ReadonlyMap<
	string,
	z.ZodType<Report>
> = new Map<string, z.ZodType<Report>>([
	["api_request", ModelRequest],
	["tool_result", ToolRun],
	["subagent_completed", SubAgentFinished],
	["user_prompt", Prompt],
]);

function madeOf(said: MadeAttributes) {
	return {
		claudeCodeSessionId: said["session.id"],
		madeAt: said["event.timestamp"],
	};
}

// A field that a report does not have is left out, not set to undefined.
function optional<Key extends string>(
	key: Key,
	value: string | undefined,
): Partial<Record<Key, string>> {
	return value === undefined ? {} : ({ [key]: value } as Record<Key, string>);
}
