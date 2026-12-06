import type { ConnectionFile } from "./connection-file.ts";
import { ConnectionFileError } from "./connection-file-error.ts";
import type { Conversation } from "./conversation.ts";
import { type ExitStatus, FAILED, SUCCEEDED } from "./exit-status.ts";

// disconnect: removes the file, readable or not, and calls nothing.
export function disconnect(
	file: ConnectionFile,
	conversation: Conversation,
): ExitStatus {
	if (!file.isThere()) {
		conversation.say("Not connected.");
		return SUCCEEDED;
	}
	return remove(file, conversation);
}

function remove(file: ConnectionFile, conversation: Conversation): ExitStatus {
	try {
		file.remove();
		conversation.say("Disconnected.");
		return SUCCEEDED;
	} catch (error) {
		if (!(error instanceof ConnectionFileError)) {
			throw error;
		}
		conversation.fail(`${error.message}.`);
		return FAILED;
	}
}
