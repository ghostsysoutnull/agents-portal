import type { Hono } from "hono";
import { z } from "zod";
import type { Message } from "../record/messages.ts";
import { answer, recordSignOfLife } from "./came-back.ts";
import { sessionNumber } from "./fields.ts";
import { readBody } from "./input.ts";
import { takes } from "./named-input.ts";
import type { PortalEnv, ProjectContext } from "./portal-env.ts";
import type { PortalRecord } from "./portal-record.ts";
import { sessionNamesOf } from "./session-names.ts";

// Only the types are checked here, before the sign of life. What fits a
// message is the record's to judge, after it.
const NewMessageInput = z.object({
	session: sessionNumber,
	text: z.string(),
});

// The addresses where a session tells the human something, and where a
// project's messages are read.
export class MessageAddresses {
	readonly #record: PortalRecord;

	constructor(record: PortalRecord) {
		this.#record = record;
	}

	addTo(api: Hono<PortalEnv>): void {
		const messages = "/projects/:project/messages";
		api.get(messages, (context) => this.#getAll(context));
		api.post(messages, takes({ body: NewMessageInput }), (context) =>
			this.#tell(context),
		);
	}

	#getAll(context: ProjectContext): Response {
		const project = context.req.param("project");
		const messages = this.#record.messages.getAll(project);
		const names = sessionNamesOf(this.#record, project);
		return answer(context, {
			messages: messages.map((message) =>
				names.withSessionName(this.#withItemTitle(message)),
			),
		});
	}

	// The work item with the title it has now.
	#withItemTitle({ item, ...message }: Message) {
		if (item === undefined) {
			return message;
		}
		const { title } = this.#record.workItems.get(item);
		return { ...message, item: { id: item, title } };
	}

	async #tell(context: ProjectContext): Promise<Response> {
		const { session, text } = await readBody(context, NewMessageInput);
		const project = context.req.param("project");
		recordSignOfLife(context, this.#record.signsOfLife, { project, session });
		const message = this.#record.messages.tell({ project, session, text });
		return answer(context, { message });
	}
}
