import { resolve } from "node:path";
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

const MAX_PORT = 65535;
const MINUTES_IN_A_DAY = 1440;

// An empty value is a mistake, not "not set", so it is refused.
const whole = (name: string, highest: number) => {
	const message = `${name} takes a whole number from 1 to ${highest}`;
	return z
		.string()
		.regex(/^\d+$/, message)
		.transform(Number)
		.refine((value) => value >= 1 && value <= highest, message);
};

const SettingsInput = z.object({
	PORT: whole("PORT", MAX_PORT).default(DEFAULT_PORT),
	DATABASE_FILE: z
		.string()
		.min(1, "DATABASE_FILE takes the path of a file")
		.default(DEFAULT_DATABASE_FILE),
	SILENCE_LIMIT_MINUTES: whole(
		"SILENCE_LIMIT_MINUTES",
		MINUTES_IN_A_DAY,
	).optional(),
});

export function readSettings(
	env: Readonly<Record<string, string | undefined>>,
): Settings {
	const parsed = SettingsInput.safeParse(env);
	if (!parsed.success) {
		throw new Error(parsed.error.issues.map(describe).join("; "));
	}
	const minutes = parsed.data.SILENCE_LIMIT_MINUTES;
	if (minutes !== undefined && isRealDataFile(parsed.data.DATABASE_FILE)) {
		throw new Error(
			"SILENCE_LIMIT_MINUTES needs DATABASE_FILE to name a file other than the real record, which is worked out with 30 minutes",
		);
	}
	return {
		port: parsed.data.PORT,
		databaseFile: parsed.data.DATABASE_FILE,
		silenceLimit:
			minutes === undefined
				? DEFAULT_SILENCE_LIMIT
				: Temporal.Duration.from({ minutes }),
	};
}

function isRealDataFile(file: string): boolean {
	return resolve(file) === DEFAULT_DATABASE_FILE;
}

function describe(issue: z.core.$ZodIssue): string {
	return issue.message;
}
