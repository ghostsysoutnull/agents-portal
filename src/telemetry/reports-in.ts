import type { Report } from "../record/reports.ts";
import type { AttributeValue, LogRecord, LogsBatch } from "./logs-batch.ts";
import { REPORT_SHAPE_OF_EVENT } from "./report-shapes.ts";

type Scalar = string | number | boolean;

// The reports of a batch that the portal takes, in their order. A log record
// of another kind, or one that lacks something the portal takes, is dropped.
export function reportsIn(batch: LogsBatch): Report[] {
	return batch.resourceLogs
		.flatMap((resourceLogs) => resourceLogs.scopeLogs)
		.flatMap((scopeLogs) => scopeLogs.logRecords)
		.flatMap(reportOf);
}

function reportOf(record: LogRecord): Report[] {
	const attributes = attributesOf(record);
	const eventName = attributes["event.name"];
	const shape =
		typeof eventName === "string"
			? REPORT_SHAPE_OF_EVENT.get(eventName)
			: undefined;
	const parsed = shape?.safeParse(attributes);
	return parsed?.success ? [parsed.data] : [];
}

function attributesOf(record: LogRecord): Record<string, Scalar> {
	return Object.fromEntries(
		record.attributes.flatMap(({ key, value }) => {
			const scalar = value && scalarOf(value);
			return scalar === undefined ? [] : [[key, scalar]];
		}),
	);
}

function scalarOf(value: AttributeValue): Scalar | undefined {
	return (
		value.stringValue ?? value.intValue ?? value.doubleValue ?? value.boolValue
	);
}
