import { fileURLToPath } from "node:url";
import { z } from "zod";
import { DEFAULT_SILENCE_LIMIT } from "./record/silence.ts";

export type Settings = {
	readonly port: number;
	readonly databaseFile: string;
	readonly silenceLimit: Temporal.Duration;
};

const DEFAULT_PORT = 4270;
const DEFAULT_DATABASE_FILE = fileURLToPath(
	new URL("../data/portal.sqlite", import.meta.url),
);

// An empty value is a mistake, not "not set", so it is refused.
const whole = (name: string) =>
	z
		.string()
		.regex(/^\d+$/, `${name} takes a whole number above 0`)
		.transform(Number)
		.refine((value) => value > 0, `${name} takes a whole number above 0`);

const SettingsInput = z.object({
	PORT: whole("PORT").default(DEFAULT_PORT),
	DATABASE_FILE: z
		.string()
		.min(1, "DATABASE_FILE takes the path of a file")
		.default(DEFAULT_DATABASE_FILE),
	SILENCE_LIMIT_MINUTES: whole("SILENCE_LIMIT_MINUTES").optional(),
});

export function readSettings(
	env: Readonly<Record<string, string | undefined>>,
): Settings {
	const parsed = SettingsInput.safeParse(env);
	if (!parsed.success) {
		throw new Error(parsed.error.issues.map(describe).join("; "));
	}
	const minutes = parsed.data.SILENCE_LIMIT_MINUTES;
	return {
		port: parsed.data.PORT,
		databaseFile: parsed.data.DATABASE_FILE,
		silenceLimit:
			minutes === undefined
				? DEFAULT_SILENCE_LIMIT
				: Temporal.Duration.from({ minutes }),
	};
}

function describe(issue: z.core.$ZodIssue): string {
	return issue.message;
}
