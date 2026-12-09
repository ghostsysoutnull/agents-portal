import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { TestContext } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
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

const POLL_MS = 20;
const LONGEST_POLL_MS = 10_000;

export function statesFolder(clone: string): string {
	return join(clone, ".git", "agents-portal-states");
}

// The file where the script keeps what went wrong last.
export function lastErrorFile(clone: string): string {
	return join(statesFolder(clone), "last-error");
}

// A noted state as the hook writes it, with each branch's tip by its full
// name, at the place in the order a test gives: 1 before 2, and both before
// any the hook notes.
export function writeNotedState(
	clone: string,
	place: number,
	tips: Readonly<Record<string, string>>,
): void {
	writeFileSync(notedStateAt(clone, place), JSON.stringify({ tips }));
}

// The file of the noted state at a place in the order.
export function notedStateAt(clone: string, place: number): string {
	return join(statesFolder(clone), `${String(place).padStart(20, "0")}-1.json`);
}

// Returns once send has written last-error, as it does at a try that does
// not reach the portal.
export async function untilLastError(clone: string): Promise<void> {
	await untilExists(lastErrorFile(clone));
}

// Returns once the file is there.
export async function untilExists(file: string): Promise<void> {
	const deadline = performance.now() + LONGEST_POLL_MS;
	while (!existsSync(file)) {
		if (performance.now() > deadline) {
			throw new Error(`${file} never came.`);
		}
		await sleep(POLL_MS);
	}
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
