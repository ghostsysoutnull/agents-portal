import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type {
	KindMadeAnswer,
	RetrospectiveStartAnswer,
	RetrospectivesAnswer,
	SortAnswer,
	SuggestionWrittenAnswer,
	WorkSinceLastAnswer,
} from "./answers.ts";
import type { ProjectApi } from "./project-api.ts";
import { RefusalError } from "./refusal-error.ts";
import {
	writeKindMade,
	writeRetrospectives,
	writeSorting,
	writeStart,
} from "./retrospective-text.ts";
import { writeStateSet, writeSuggestionMade } from "./suggestion-text.ts";
import { sessionField, type Tool } from "./tool.ts";
import type { ToolAnswers } from "./tool-answers.ts";

const NAME = "retrospective";

const PATH = ["retrospectives"];

const SINCE_LAST_PATH = [...PATH, "since-last"];

// The schema checks only the types. An empty list of findings, or one too
// long, is the address's to refuse.
const INPUT_SHAPE = {
	session: sessionField,
	action: z.string().describe("start, read, kind, sort, suggest or state"),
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
	text: z
		.string()
		.optional()
		.describe(
			"For suggest: what to change in how the agents work, in one sentence on one line.",
		),
	kind: z
		.int()
		.positive()
		.optional()
		.describe(
			"For suggest: the number of the kind of fault it should bring down.",
		),
	suggestion: z
		.int()
		.positive()
		.optional()
		.describe("For state: the suggestion's number."),
	state: z
		.string()
		.optional()
		.describe("For state: in-effect, helped or withdrawn."),
	commit: z
		.string()
		.optional()
		.describe(
			"For state in-effect: the id of the commit that put it into effect, 40 characters.",
		),
	why: z
		.string()
		.optional()
		.describe("For state helped or withdrawn: why, in one line."),
};

type Call = z.infer<z.ZodObject<typeof INPUT_SHAPE>>;

// Each action sends its own fields alone. A field it lacks is left out of the
// body, for the address to refuse.
type Action = (api: ProjectApi, call: Call) => Promise<string>;

const ACTIONS: ReadonlyMap<string, Action> = new Map<string, Action>([
	[
		"start",
		async (api, { session }) => {
			const start = await api.post<RetrospectiveStartAnswer>(PATH, {
				session,
			});
			return writeStart(start, await getSinceLast(api));
		},
	],
	[
		"read",
		async (api, { session }) => {
			const reading = await api.get<RetrospectivesAnswer>(PATH, session);
			return writeRetrospectives(reading, await getSinceLast(api));
		},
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
	[
		"suggest",
		async (api, { session, text, kind }) =>
			writeSuggestionMade(
				await api.post<SuggestionWrittenAnswer>([...PATH, "suggestions"], {
					session,
					text,
					kind,
				}),
			),
	],
	[
		"state",
		async (api, { session, suggestion, state, commit, why }) =>
			writeStateSet(
				await api.post<SuggestionWrittenAnswer>(
					[
						...PATH,
						"suggestions",
						String(requireSuggestion(suggestion)),
						"state",
					],
					{ session, state, commit, why },
				),
			),
	],
]);

export class RetrospectiveTool implements Tool {
	addTo(server: McpServer, answers: ToolAnswers): void {
		server.registerTool(
			NAME,
			{
				description:
					"Start, take over or read a retrospective, make kinds of fault and sort findings into them, and make and judge suggestions.",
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

// Read after the action's own call, which was the session's sign of life.
async function getSinceLast(api: ProjectApi): Promise<WorkSinceLastAnswer> {
	return api.getNamingNoSession<WorkSinceLastAnswer>(SINCE_LAST_PATH);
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

// The suggestion is named in the address, so a call without it is refused
// before any call of the API.
function requireSuggestion(suggestion: number | undefined): number {
	if (suggestion === undefined) {
		throw new RefusalError({
			refusal:
				'The action state needs "suggestion": the number of the suggestion to set.',
		});
	}
	return suggestion;
}

// Such as: start, read, kind and sort.
function listActions(): string {
	const names = [...ACTIONS.keys()];
	return `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}
