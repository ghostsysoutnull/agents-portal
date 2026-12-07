import type { CameBack } from "../api/came-back.ts";
import type {
	LeadAnswer,
	Refusal,
	SessionAnswer,
	WorkItemAnswer,
} from "./answers.ts";
import { RefusalError } from "./refusal-error.ts";

// The REST API, called inside the process. A fault of the portal itself is
// thrown, not answered.
export type RestApi = {
	request(path: string, init: RequestInit): Response | Promise<Response>;
};

// The REST API of one project, as one tool call uses it. It keeps what the
// calls tell a session that came back, so that the tool can pass it on, and
// the session a lead opened, so that the call's line can name it.
export class ProjectApi {
	readonly #api: RestApi;
	readonly #project: string;
	#cameBack: CameBack | undefined;
	#openedSession: number | undefined;

	constructor(api: RestApi, project: string) {
		this.#api = api;
		this.#project = project;
	}

	// A read names its session, so that it is a sign of life. The query's
	// values that are absent are left out.
	async get<Answer>(
		pathSegments: readonly string[],
		session: number,
		query: Readonly<Record<string, string | undefined>> = {},
	): Promise<Answer> {
		const path = `${this.#pathOf(pathSegments)}?${queryOf({ ...query, session: String(session) })}`;
		return this.#call(path, { method: "GET" });
	}

	// A read that names no session, so that it is no sign of life: for a
	// second read in one tool call.
	async getNamingNoSession<Answer>(
		pathSegments: readonly string[],
	): Promise<Answer> {
		return this.#call(this.#pathOf(pathSegments), { method: "GET" });
	}

	async post<Answer>(
		pathSegments: readonly string[],
		body: object,
	): Promise<Answer> {
		return this.#call(this.#pathOf(pathSegments), {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify(body),
		});
	}

	async lead(lead: object): Promise<LeadAnswer> {
		const answer = await this.post<LeadAnswer>(["lead"], lead);
		this.#openedSession = answer.session;
		return answer;
	}

	// The work item the session holds. A session that holds none is refused.
	async getHeld(session: number): Promise<WorkItemAnswer> {
		const { item } = await this.get<SessionAnswer>(
			["sessions", String(session)],
			session,
		);
		if (item === undefined) {
			throw new RefusalError({
				refusal: `Session ${session} holds no work item: claim one first.`,
			});
		}
		return item;
	}

	// As the tool was called with it, which is the project's key once a call
	// has been answered.
	getProjectKey(): string {
		return this.#project;
	}

	findCameBack(): CameBack | undefined {
		return this.#cameBack;
	}

	findOpenedSession(): number | undefined {
		return this.#openedSession;
	}

	#pathOf(pathSegments: readonly string[]): string {
		return ["projects", this.#project, ...pathSegments]
			.map((segment) => `/${encodeURIComponent(segment)}`)
			.join("");
	}

	async #call<Answer>(path: string, init: RequestInit): Promise<Answer> {
		const response = await this.#api.request(path, init);
		const answer = await response.json();
		this.#cameBack ??= answer.cameBack;
		if (!response.ok) {
			throw new RefusalError(answer as Refusal);
		}
		return answer as Answer;
	}
}

function queryOf(values: Readonly<Record<string, string | undefined>>): string {
	const present = Object.entries(values).flatMap(([name, value]) =>
		value === undefined ? [] : [[name, value]],
	);
	return new URLSearchParams(present).toString();
}
