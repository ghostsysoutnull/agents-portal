import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { workItemKind } from "../api/fields.ts";
import type { WorkItemAnswer, WorkItemDetail } from "./answers.ts";
import type { ProjectApi } from "./project-api.ts";
import { RefusalError } from "./refusal-error.ts";
import { sessionField, type Tool } from "./tool.ts";
import { getActionNamed } from "./tool-actions.ts";
import type { ToolAnswers } from "./tool-answers.ts";

const NAME = "manage";

// The schema checks only the types. A field an action needs and lacks is the
// address's to refuse.
const INPUT_SHAPE = {
	session: sessionField,
	action: z
		.string()
		.describe("create, edit, note, order, archive, restore, cause or release"),
	item: z
		.string()
		.optional()
		.describe("For every action but create and order: the work item's id."),
	kind: workItemKind
		.optional()
		.describe("For create, and for edit when it changes."),
	title: z
		.string()
		.optional()
		.describe(
			"For create and edit: what it is, or for a defect what goes wrong, in a human's words, on one line.",
		),
	description: z
		.string()
		.optional()
		.describe(
			"For create and edit: one line that says what it is, then the parts `You get:`, `Includes:`, `Before it:`, `Left out:`, `More:`; for a defect `Seen:`, `Expected:`, `You get:`, `Not known:`, `More:`.",
		),
	text: z
		.string()
		.optional()
		.describe(
			"For note: where the work item stands in one sentence, or a first line and then the parts `Done so far:`, `Next:`, `Watch out:`, `More:`.",
		),
	items: z
		.array(z.string())
		.optional()
		.describe(
			"For order: the ids of the open work items to put first, in the order wanted.",
		),
	cause: z
		.string()
		.optional()
		.describe("For cause: the id of the work item that caused the defect."),
};

type Call = z.infer<z.ZodObject<typeof INPUT_SHAPE>>;

// Each action sends its own fields alone. A field it lacks is left out of the
// body, for the address to refuse.
type Action = (api: ProjectApi, call: Call) => Promise<string>;

const ACTIONS: ReadonlyMap<string, Action> = new Map<string, Action>([
	[
		"create",
		async (api, { session, kind, title, description }) => {
			const { item } = await api.post<WorkItemDetail>(["items"], {
				session,
				kind,
				title,
				description,
			});
			return `Created ${item.id}.`;
		},
	],
	onWorkItem(
		"edit",
		({ title, description, kind }) => ({ title, description, kind }),
		({ id }) => `Edited ${id}.`,
	),
	onWorkItem(
		"note",
		({ text }) => ({ text }),
		({ id }) => `Added a note to ${id}.`,
	),
	[
		"order",
		async (api, { session, items }) => {
			await api.post(["order"], { session, items });
			// The address refuses a call without the list, so it is here.
			const count = items?.length ?? 0;
			return `Put ${workItemsText(count)} first in the open work.`;
		},
	],
	onWorkItem(
		"archive",
		() => ({}),
		({ id }) => `Archived ${id}.`,
	),
	onWorkItem(
		"restore",
		() => ({}),
		({ id }) => `Brought ${id} back.`,
	),
	onWorkItem(
		"cause",
		({ cause }) => ({ cause }),
		({ id, cause }) => `Recorded ${cause} as the cause of ${id}.`,
	),
	onWorkItem(
		"release",
		() => ({}),
		({ id }) => `Released ${id}.`,
	),
]);

export class ManageTool implements Tool {
	addTo(server: McpServer, answers: ToolAnswers): void {
		server.registerTool(
			NAME,
			{
				description:
					"Put the record right: create, edit, note, order, archive, restore, record a defect's cause, or release a claim.",
				inputSchema: INPUT_SHAPE,
			},
			(call) =>
				answers.answer(
					{ tool: NAME, session: call.session, input: call },
					(api) => getActionNamed(ACTIONS, call.action)(api, call),
				),
		);
	}
}

// An action whose address is the work item's, followed by the action's name,
// and whose line names the work item as the address answers it.
function onWorkItem(
	name: string,
	fieldsOf: (call: Call) => object,
	write: (item: WorkItemAnswer) => string,
): [string, Action] {
	const action: Action = async (api, call) => {
		const id = requireItem(name, call.item);
		const { item } = await api.post<WorkItemDetail>(["items", id, name], {
			session: call.session,
			...fieldsOf(call),
		});
		return write(item);
	};
	return [name, action];
}

// The work item is named in the address, so a call without it, or with an
// id of no character, is refused before any call of the API.
function requireItem(action: string, item: string | undefined): string {
	if (item === undefined || item === "") {
		throw new RefusalError({
			refusal: `The action ${action} needs "item": the id of the work item.`,
		});
	}
	return item;
}

// Such as "1 work item" or "3 work items".
function workItemsText(count: number): string {
	return count === 1 ? "1 work item" : `${count} work items`;
}
