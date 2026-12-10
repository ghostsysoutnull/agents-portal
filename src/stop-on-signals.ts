// What the portal stops before it ends: the scripts it runs.
export type ScriptsToStop = {
	stopAll(): Promise<void>;
};

// Ctrl+C, a stop of the service, and the portal's terminal closed.
const STOP_SIGNALS: readonly NodeJS.Signals[] = ["SIGINT", "SIGTERM", "SIGHUP"];

// On the first of these signals the portal stops every script it runs, then
// ends as that signal ends a process with no handler for it, so that systemd
// reads the stop as it would without this. A second signal meanwhile
// changes nothing. Installed only where the portal is started for real: a
// test's process keeps its own signals.
export function stopOnSignals(scripts: ScriptsToStop): void {
	let isStopping = false;
	const stop = async (signal: NodeJS.Signals): Promise<void> => {
		if (isStopping) {
			return;
		}
		isStopping = true;
		await scripts.stopAll();
		for (const each of STOP_SIGNALS) {
			process.removeListener(each, stop);
		}
		process.kill(process.pid, signal);
	};
	for (const signal of STOP_SIGNALS) {
		process.on(signal, stop);
	}
}
