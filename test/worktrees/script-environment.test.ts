import assert from "node:assert/strict";
import { test } from "node:test";
import { scriptEnvironmentOf } from "../../src/worktrees/script-environment.ts";

test("the script gets HOME, USER and LANG as the portal has them, its own PATH, and nothing else", () => {
	const environment = scriptEnvironmentOf({
		HOME: "/home/me",
		USER: "me",
		LANG: "en_US.UTF-8",
		PATH: "/home/me/.nvm/versions/node/v26/bin:/usr/bin",
		npm_config_prefix: "/home/me/.nvm",
		GIT_DIR: "/elsewhere/.git",
	});

	assert.deepEqual(environment, {
		HOME: "/home/me",
		USER: "me",
		LANG: "en_US.UTF-8",
		PATH: "/usr/local/bin:/usr/bin:/bin",
	});
});

test("a name the portal does not have is left out, and PATH is given all the same", () => {
	assert.deepEqual(scriptEnvironmentOf({ HOME: "/home/me" }), {
		HOME: "/home/me",
		PATH: "/usr/local/bin:/usr/bin:/bin",
	});
});
