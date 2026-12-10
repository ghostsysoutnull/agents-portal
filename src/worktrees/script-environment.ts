// The PATH the script and git run with, whatever the portal's own is: the
// portal's starts with npm's and nvm's folders.
const SCRIPT_PATH = "/usr/local/bin:/usr/bin:/bin";

// What the portal hands the worktree script of its own environment, each when
// it has it. SSH_AUTH_SOCK lets a key held by an SSH agent reach a remote.
const KEPT_NAMES = ["HOME", "USER", "LANG", "SSH_AUTH_SOCK"] as const;

// Git fails at once where it would ask for a user name or a password.
const NO_TERMINAL_PROMPT = "0";

// The environment the portal runs the worktree script with: the names above
// as the portal has them, PATH as above, GIT_TERMINAL_PROMPT=0, and nothing
// else.
export function scriptEnvironmentOf(
	portalEnvironment: NodeJS.ProcessEnv,
): Readonly<Record<string, string>> {
	const kept = KEPT_NAMES.flatMap((name) => {
		const value = portalEnvironment[name];
		return value === undefined ? [] : [[name, value] as const];
	});
	return {
		...Object.fromEntries(kept),
		PATH: SCRIPT_PATH,
		GIT_TERMINAL_PROMPT: NO_TERMINAL_PROMPT,
	};
}
