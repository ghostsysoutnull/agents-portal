import { z } from "zod";

// An OTLP attribute value as JSON. OTLP writes a 64-bit number as a number or
// as text, so both are let through here; each report decides what it accepts.
const AttributeValue = z.object({
	stringValue: z.string().optional(),
	intValue: z.union([z.number(), z.string()]).optional(),
	doubleValue: z.union([z.number(), z.string()]).optional(),
	boolValue: z.boolean().optional(),
});

const Attribute = z.object({
	key: z.string(),
	value: AttributeValue.optional(),
});

// OTLP leaves out a list that is empty.
const LogRecord = z.object({ attributes: z.array(Attribute).default([]) });
const ScopeLogs = z.object({ logRecords: z.array(LogRecord).default([]) });
const ResourceLogs = z.object({ scopeLogs: z.array(ScopeLogs).default([]) });

// The body of a POST /v1/logs: OTLP logs as JSON.
export const LogsBatch = z.object({ resourceLogs: z.array(ResourceLogs) });

export type LogsBatch = z.output<typeof LogsBatch>;

export type LogRecord = z.output<typeof LogRecord>;

export type AttributeValue = z.output<typeof AttributeValue>;
