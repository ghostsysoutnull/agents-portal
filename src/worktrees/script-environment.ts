// The PATH the script and git run with, whatever the portal's own is: the
// portal's starts with npm's and nvm's folders.
const SCRIPT_PATH = "/usr/local/bin:/usr/bin:/bin";

// What the portal hands the worktree script of its own environment.
const KEPT_NAMES = ["HOME", "USER", "LANG"] as const;

// The environment the portal runs the worktree script with: HOME, USER and
// LANG as the portal has them, PATH as above, and nothing else.
export function scriptEnvironmentOf(
	portalEnvironment: NodeJS.ProcessEnv,
): Readonly<Record<string, string>> {
	const kept = KEPT_NAMES.flatMap((name) => {
		const value = portalEnvironment[name];
		return value === undefined ? [] : [[name, value] as const];
	});
	return { ...Object.fromEntries(kept), PATH: SCRIPT_PATH };
}
