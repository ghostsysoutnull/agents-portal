import assert from "node:assert/strict";
import {
	chmodSync,
	existsSync,
	readdirSync,
	readFileSync,
	writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { Repositories } from "./repositories.ts";

// Never the real portal's address: were a refusal to fail, the test's commits
// would reach the real record. Port 9 is one where nothing listens.
const NO_PORTAL_URL = "http://127.0.0.1:9/mcp/TP";

const FOREIGN_HOOK = "#!/bin/sh\n# a hook of the clone's own\nexit 0\n";

// The refusals of install, in the order they are tried. Each test's clone has
// its own fault and every fault after it, so that it shows which comes first.
const REFUSALS = [
	/^Refused: this folder is not inside the working tree of a git clone\.\n$/,
	/^Refused: git version 2\.27\.0 is older than git 2\.28, which the hook needs\.\n$/,
	/^Refused: this clone is shallow: it holds only part of its history\.\n$/,
	/^Refused: this clone keeps its hooks elsewhere, in core\.hooksPath\.\n$/,
	/^Refused: \.mcp\.json at the top of the working tree has no url of the server agents-portal under mcpServers that ends in \/mcp\/\{project\}\.\n$/,
	/^Refused: the hooks folder has a reference-transaction hook of its own, and it is left as it is\.\n$/,
];

type Fault = "shallow" | "hooks-path" | "registration" | "foreign-hook";
const FAULTS: readonly Fault[] = [
	"shallow",
	"hooks-path",
	"registration",
	"foreign-hook",
];

const repositories = new Repositories();
before(async () => {
	await repositories.remote();
	const seed = await repositories.clone("seed", "unused");
	await repositories.commit(seed, "AP-1: first");
	await repositories.commit(seed, "AP-1: second");
	await repositories.git(seed, "push", "-q", "origin", "main");
});
after(() => repositories.remove());

test("install refuses a folder that is no working tree of a clone", async () => {
	const folder = repositories.folderOf("plain");

	const run = await repositories.script(folder, "install");

	assert.equal(run.code, 1);
	assert.match(run.stderr, REFUSALS[0] as RegExp);
	assert.deepEqual(readdirSync(folder), []);
});

test("install refuses git older than 2.28, before the other faults", async () => {
	const clone = await cloneWithFaults("old-git", FAULTS);
	const gitStandIn = await oldGitStandIn();

	const run = await repositories.script(clone, "install", {
		PATH: `${gitStandIn}:${process.env.PATH}`,
	});

	assertRefusedWithNothingChanged(clone, run, REFUSALS[1] as RegExp);
});

for (const [index, fault] of FAULTS.entries()) {
	test(`install refuses a clone with the fault ${fault}, before the faults after it`, async () => {
		const clone = await cloneWithFaults(fault, FAULTS.slice(index));

		const run = await repositories.script(clone, "install");

		assertRefusedWithNothingChanged(clone, run, REFUSALS[index + 2] as RegExp);
	});
}

test("install refuses a registration whose url does not end in /mcp/{project}", async () => {
	const clone = await cloneWithFaults("wrong-url", []);
	writeFileSync(
		join(clone, ".mcp.json"),
		JSON.stringify({
			mcpServers: {
				"agents-portal": { url: NO_PORTAL_URL.replace("/mcp/TP", "/api") },
			},
		}),
	);

	const run = await repositories.script(clone, "install");

	assertRefusedWithNothingChanged(clone, run, REFUSALS[4] as RegExp);
});

async function cloneWithFaults(
	name: string,
	faults: readonly Fault[],
): Promise<string> {
	const clone = repositories.path(name);
	const depth = faults.includes("shallow") ? ["--depth", "1"] : [];
	const remote = `file://${repositories.path("remote.git")}`;
	await repositories.git(
		repositories.folder,
		"clone",
		"-q",
		...depth,
		remote,
		clone,
	);
	if (faults.includes("hooks-path")) {
		await repositories.git(clone, "config", "core.hooksPath", "elsewhere");
	}
	if (!faults.includes("registration")) {
		writeFileSync(
			join(clone, ".mcp.json"),
			JSON.stringify({
				mcpServers: {
					"agents-portal": { url: NO_PORTAL_URL },
				},
			}),
		);
	}
	if (faults.includes("foreign-hook")) {
		writeFileSync(
			join(clone, ".git", "hooks", "reference-transaction"),
			FOREIGN_HOOK,
		);
	}
	return clone;
}

// A folder with a git that says it is 2.27.0, and is the real git otherwise.
async function oldGitStandIn(): Promise<string> {
	const realGit = (
		await repositories.run(repositories.folder, ["sh", "-c", "command -v git"])
	).stdout.trim();
	const folder = repositories.folderOf("old-git-bin");
	const standIn = join(folder, "git");
	writeFileSync(
		standIn,
		`#!/bin/sh\nif [ "$1" = --version ]; then echo "git version 2.27.0"; exit 0; fi\nexec ${realGit} "$@"\n`,
	);
	chmodSync(standIn, 0o755);
	return folder;
}

function assertRefusedWithNothingChanged(
	clone: string,
	run: { code: number | null; stdout: string; stderr: string },
	refusal: RegExp,
): void {
	assert.equal(run.code, 1);
	assert.equal(run.stdout, "");
	assert.match(run.stderr, refusal);
	const hooks = join(clone, ".git", "hooks");
	assert.ok(!readdirSync(hooks).includes("agents-portal-repository.py"));
	assert.ok(!existsSync(join(clone, ".git", "agents-portal-states")));
	const hook = join(hooks, "reference-transaction");
	if (existsSync(hook)) {
		assert.equal(readFileSync(hook, "utf8"), FOREIGN_HOOK);
	}
}
