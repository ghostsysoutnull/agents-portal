import assert from "node:assert/strict";
import { test } from "node:test";
import { scriptEnvironmentOf } from "../../src/worktrees/script-environment.ts";

test("the script gets HOME, USER, LANG and SSH_AUTH_SOCK as the portal has them, its own PATH, no terminal prompt of git, and nothing else", () => {
	const environment = scriptEnvironmentOf({
		HOME: "/home/me",
		USER: "me",
		LANG: "en_US.UTF-8",
		SSH_AUTH_SOCK: "/tmp/ssh-agent.sock",
		PATH: "/home/me/.nvm/versions/node/v26/bin:/usr/bin",
		npm_config_prefix: "/home/me/.nvm",
		GIT_DIR: "/elsewhere/.git",
		GIT_TERMINAL_PROMPT: "1",
	});

	assert.deepEqual(environment, {
		HOME: "/home/me",
		USER: "me",
		LANG: "en_US.UTF-8",
		SSH_AUTH_SOCK: "/tmp/ssh-agent.sock",
		PATH: "/usr/local/bin:/usr/bin:/bin",
		GIT_TERMINAL_PROMPT: "0",
	});
});

test("a name the portal does not have is left out, and PATH and GIT_TERMINAL_PROMPT are given all the same", () => {
	assert.deepEqual(scriptEnvironmentOf({ HOME: "/home/me" }), {
		HOME: "/home/me",
		PATH: "/usr/local/bin:/usr/bin:/bin",
		GIT_TERMINAL_PROMPT: "0",
	});
});
