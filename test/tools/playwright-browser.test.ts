import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
	chmodSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, test } from "node:test";
import { fileURLToPath } from "node:url";

const SOURCED = fileURLToPath(
	new URL("../../tools/playwright-browser.sh", import.meta.url),
);

let folder: string;
let browserHome: string;
let calls: string;
beforeEach(() => {
	folder = mkdtempSync(join(tmpdir(), "playwright-browser-test-"));
	browserHome = join(folder, "cache", "agents-portal-page-picture");
	calls = join(folder, "calls");
	const bin = join(folder, "bin");
	mkdirSync(bin);
	// Each records its call, and fails when FAILING names its last argument.
	for (const tool of ["npm", "npx"]) {
		const file = join(bin, tool);
		writeFileSync(
			file,
			`#!/bin/sh\necho "${tool} $*" >> "$CALLS"\nfor last; do :; done\n[ "$last" != "$FAILING" ]\n`,
		);
		chmodSync(file, 0o755);
	}
});
afterEach(() => rmSync(folder, { recursive: true, force: true }));

// Called before `||`, where `set -e` does not hold, as site-refresh.sh calls it.
function fetchBrowser(failing = "") {
	return spawnSync(
		"bash",
		["-c", `set -e; . "${SOURCED}"; fetch_browser || echo "fetch failed"`],
		{
			encoding: "utf8",
			env: {
				...process.env,
				PATH: `${join(folder, "bin")}:${process.env.PATH}`,
				XDG_CACHE_HOME: join(folder, "cache"),
				CALLS: calls,
				FAILING: failing,
			},
		},
	);
}

function callsMade(): string[] {
	return existsSync(calls)
		? readFileSync(calls, "utf8").trim().split("\n")
		: [];
}

test("the first fetch installs Playwright, then its Chromium", () => {
	const run = fetchBrowser();

	assert.equal(run.stdout, "");
	assert.deepEqual(callsMade(), [
		"npm init -y",
		"npm install --silent playwright",
		"npx playwright install chromium",
	]);
});

test("the browser is kept in the user's cache folder", () => {
	fetchBrowser();

	assert.ok(existsSync(browserHome));
});

test("with Playwright there already, only its Chromium is installed", () => {
	mkdirSync(join(browserHome, "node_modules", "playwright"), {
		recursive: true,
	});

	fetchBrowser();

	assert.deepEqual(callsMade(), ["npx playwright install chromium"]);
});

test("a failed install of Playwright stops the fetch, and the fetch fails", () => {
	const run = fetchBrowser("playwright");

	assert.equal(run.stdout, "fetch failed\n");
	assert.deepEqual(callsMade(), [
		"npm init -y",
		"npm install --silent playwright",
	]);
});

test("a failed install of Chromium fails the fetch", () => {
	const run = fetchBrowser("chromium");

	assert.equal(run.stdout, "fetch failed\n");
});
