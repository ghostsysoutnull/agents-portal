import type { RestApi } from "../pages/pages.ts";

// What the REST API answers at a path, read inside the process. An answer
// that is not ok throws, for the pass of the project to log.
export async function readAnswer<Answer>(
	api: RestApi,
	path: string,
): Promise<Answer> {
	const response = await api.request(path);
	if (!response.ok) {
		throw new Error(`The REST API answered ${path} with ${response.status}`);
	}
	return (await response.json()) as Answer;
}
