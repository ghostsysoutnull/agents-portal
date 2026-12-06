import { connectionText } from "./connection.ts";
import type { ConnectionFile } from "./connection-file.ts";
import type { Conversation } from "./conversation.ts";
import { type ExitStatus, SUCCEEDED } from "./exit-status.ts";

// status: reads the file and calls nothing.
export function showStatus(
	file: ConnectionFile,
	conversation: Conversation,
): ExitStatus {
	conversation.say(statusLine(file));
	return SUCCEEDED;
}

function statusLine(file: ConnectionFile): string {
	const reading = file.read();
	if (reading.kind === "connected") {
		return `Connected to ${connectionText(reading.connection)}.`;
	}
	if (reading.kind === "cannot be read") {
		return `Not connected: ${file.path()} ${reading.reason}.`;
	}
	return "Not connected.";
}
