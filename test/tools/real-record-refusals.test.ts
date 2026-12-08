import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, test } from "node:test";

// The scripts of this folder, whose code is not the service's folder's, run
// with the portal's own code on the real record of a home folder of their own.
const TOOLS = resolve(import.meta.dirname, "../../tools");

// Long enough for Node to start and refuse; a portal that did start would be
// stopped here, on a port and a record of the test's own.
const LONGEST_RUN_MILLISECONDS = 30_000;

const OUTSIDE_SERVICE_FOLDER =
	"FAILED: DATABASE_FILE names the real record, which only the code of the service's folder opens; leave DATABASE_FILE unset for the real portal, or name a file of your own\n";

let home: string;
let recordFolder: string;
beforeEach(() => {
	home = mkdtempSync(join(tmpdir(), "real-record-"));
	recordFolder = join(home, ".local/share/agents-portal");
	mkdirSync(recordFolder, { recursive: true });
});
afterEach(() => rmSync(home, { recursive: true, force: true }));

function runScript(script: string, args: readonly string[] = []) {
	const ran = spawnSync("bash", [join(TOOLS, script), ...args], {
		env: {
			...process.env,
			HOME: home,
			NVM_DIR: process.env.NVM_DIR ?? join(homedir(), ".nvm"),
			PORT: "4299",
			DATABASE_FILE: join(recordFolder, "portal.sqlite"),
		},
		encoding: "utf8",
		timeout: LONGEST_RUN_MILLISECONDS,
	});
	return { code: ran.status, stdout: ran.stdout, stderr: ran.stderr };
}

function nameServiceFolder(folder: string): void {
	writeFileSync(join(recordFolder, "service-folder"), `${folder}\n`);
}

test("telegram.sh refuses the real record to the code of a folder other than the one service-folder names", () => {
	nameServiceFolder(join(home, "agents-portal-service"));

	const run = runScript("telegram.sh", ["status"]);

	assert.equal(run.code, 1);
	assert.equal(run.stderr, OUTSIDE_SERVICE_FOLDER);
	assert.equal(run.stdout, "");
});

test("telegram.sh refuses the real record when no service-folder names a folder", () => {
	const run = runScript("telegram.sh", ["status"]);

	assert.equal(
		run.stderr,
		`FAILED: DATABASE_FILE names the real record, but ${recordFolder}/service-folder does not say which folder's code opens it; run: bash tools/portal-service.sh install\n`,
	);
});

test("start-portal.sh refuses the real record to the code of a folder other than the one service-folder names", () => {
	nameServiceFolder(join(home, "agents-portal-service"));

	const run = runScript("start-portal.sh");

	assert.equal(run.code, 1);
	assert.match(
		run.stderr,
		/^DATABASE_FILE names the real record, which only the code of the service's folder opens; leave DATABASE_FILE unset for the real portal, or name a file of your own$/m,
	);
});
