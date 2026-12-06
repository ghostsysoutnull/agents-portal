import type { TestContext } from "node:test";
import { Repositories } from "./repositories.ts";
import { ServedPortal } from "./served-portal.ts";

// A portal on a port, a bare remote, and the clone "work" of it with the
// script installed. Both are gone after the test.
export type Scene = {
	readonly portal: ServedPortal;
	readonly repositories: Repositories;
	readonly clone: string;
};

export async function sceneWithPortal(t: TestContext): Promise<{
	portal: ServedPortal;
	repositories: Repositories;
}> {
	const portal = await ServedPortal.start();
	const repositories = new Repositories();
	t.after(async () => {
		await portal.stop();
		repositories.remove();
	});
	return { portal, repositories };
}

export async function installedScene(t: TestContext): Promise<Scene> {
	const { portal, repositories } = await sceneWithPortal(t);
	await repositories.remote();
	const clone = await repositories.clone("work", portal.mcpUrl());
	await install(repositories, clone);
	return { portal, repositories, clone };
}

export async function install(
	repositories: Repositories,
	clone: string,
): Promise<void> {
	const run = await repositories.script(clone, "install");
	if (run.code !== 0) {
		throw new Error(`install refused: ${run.stderr}`);
	}
}

// The ids of the commits the portal has, by their state.
export async function idsInState(
	portal: ServedPortal,
	state: string,
): Promise<string[]> {
	const commits = await portal.commits();
	return commits
		.filter((commit) => commit.state === state)
		.map((commit) => commit.id);
}

// The portal's commit of this id.
// biome-ignore lint/suspicious/noExplicitAny: each test knows the shape it asked for.
export async function commitOf(portal: ServedPortal, id: string): Promise<any> {
	const commits = await portal.commits();
	return commits.find((commit) => commit.id === id);
}
