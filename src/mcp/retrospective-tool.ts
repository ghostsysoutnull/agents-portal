import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type {
	KindMadeAnswer,
	RetrospectiveStartAnswer,
	RetrospectivesAnswer,
	SortAnswer,
} from "./answers.ts";
import type { ProjectApi } from "./project-api.ts";
import { RefusalError } from "./refusal-error.ts";
import {
	writeKindMade,
	writeRetrospectives,
	writeSorting,
	writeStart,
} from "./retrospective-text.ts";
import { sessionField, type Tool } from "./tool.ts";
import type { ToolAnswers } from "./tool-answers.ts";

const NAME = "retrospective";

const PATH = ["retrospectives"];

// The schema checks only the types. An empty list of findings, or one too
// long, is the address's to refuse.
const INPUT_SHAPE = {
	session: sessionField,
	action: z.string().describe("start, read, kind or sort"),
	name: z
		.string()
		.optional()
		.describe(
			"For kind: what went wrong, not where, in a few words on one line, with no full stop.",
		),
	belongs: z
		.string()
		.optional()
		.describe(
			"For kind: which faults belong under it, in one sentence on one line.",
		),
	findings: z
		.array(
			z.object({
				item: z.string(),
				number: z.int().positive(),
				kind: z.int().positive(),
			}),
		)
		.optional()
		.describe(
			"For sort: up to 200 findings, each with its work item, its number and its kind.",
		),
};

type Call = z.infer<z.ZodObject<typeof INPUT_SHAPE>>;

// Each action sends its own fields alone. A field it lacks is left out of the
// body, for the address to refuse.
type Action = (api: ProjectApi, call: Call) => Promise<string>;

const ACTIONS: ReadonlyMap<string, Action> = new Map<string, Action>([
	[
		"start",
		async (api, { session }) =>
			writeStart(await api.post<RetrospectiveStartAnswer>(PATH, { session })),
	],
	[
		"read",
		async (api, { session }) =>
			writeRetrospectives(await api.get<RetrospectivesAnswer>(PATH, session)),
	],
	[
		"kind",
		async (api, { session, name, belongs }) =>
			writeKindMade(
				await api.post<KindMadeAnswer>([...PATH, "kinds"], {
					session,
					name,
					belongs,
				}),
			),
	],
	[
		"sort",
		async (api, { session, findings }) =>
			writeSorting(
				await api.post<SortAnswer>([...PATH, "sort"], { session, findings }),
			),
	],
]);

export class RetrospectiveTool implements Tool {
	addTo(server: McpServer, answers: ToolAnswers): void {
		server.registerTool(
			NAME,
			{
				description:
					"Start, take over or read a retrospective, make kinds of fault and sort findings into them.",
				inputSchema: INPUT_SHAPE,
			},
			(call) =>
				answers.answer(
					{ tool: NAME, session: call.session, input: call },
					(api) => actionNamed(call.action)(api, call),
				),
		);
	}
}

// An action that is not known is refused before any call of the API.
function actionNamed(name: string): Action {
	const action = ACTIONS.get(name);
	if (action === undefined) {
		throw new RefusalError({
			refusal: `No action "${name}": the actions are ${listActions()}.`,
		});
	}
	return action;
}

// Such as: start, read, kind and sort.
function listActions(): string {
	const names = [...ACTIONS.keys()];
	return `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}
