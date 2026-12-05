import { readFileSync } from "node:fs";

// The Claude Code session id on every report of the two fixture batches.
export const FIXTURE_SESSION_ID = "fa2241a6-4752-4361-b807-b7b51373d098";

export type FixtureName = "first-batch" | "second-batch";

// A body a real Claude Code session sent, as it arrived.
export function fixtureBatch(name: FixtureName): object {
	const file = new URL(`fixtures/${name}.json`, import.meta.url);
	return JSON.parse(readFileSync(file, "utf8"));
}

type AttributeValue =
	| { readonly stringValue: string }
	| { readonly intValue: number | string }
	| { readonly doubleValue: number }
	| { readonly boolValue: boolean };

// A batch made by hand: one log record for each set of attributes.
export function batchOf(
	...records: ReadonlyArray<Readonly<Record<string, AttributeValue>>>
): object {
	return {
		resourceLogs: [
			{
				scopeLogs: [
					{
						logRecords: records.map((attributes) => ({
							attributes: Object.entries(attributes).map(([key, value]) => ({
								key,
								value,
							})),
						})),
					},
				],
			},
		],
	};
}

// The attributes of a tool run by the main agent, as Claude Code writes them.
export function toolResult(): Record<string, AttributeValue> {
	return {
		"session.id": { stringValue: FIXTURE_SESSION_ID },
		"user.email": { stringValue: "human@example.com" },
		"event.name": { stringValue: "tool_result" },
		"event.timestamp": { stringValue: "2026-12-05T16:11:13.370Z" },
		tool_name: { stringValue: "Bash" },
		duration_ms: { stringValue: "60" },
		tool_input_size_bytes: { stringValue: "64" },
		tool_result_size_bytes: { stringValue: "11" },
	};
}

// The attributes of a model request by the main agent, made at the time given.
export function apiRequest(
	madeAt: Temporal.Instant,
): Record<string, AttributeValue> {
	return {
		"session.id": { stringValue: FIXTURE_SESSION_ID },
		"event.name": { stringValue: "api_request" },
		"event.timestamp": { stringValue: madeAt.toString() },
		model: { stringValue: "claude-haiku-5-5" },
		effort: { stringValue: "medium" },
		input_tokens: { intValue: 10 },
		output_tokens: { intValue: 20 },
		cache_read_tokens: { intValue: 30 },
		cache_creation_tokens: { intValue: 40 },
		cost_usd: { doubleValue: 0.25 },
		duration_ms: { intValue: 1000 },
	};
}
