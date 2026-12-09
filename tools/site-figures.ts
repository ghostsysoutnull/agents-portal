// The public site's figures: read from two answers of the portal's API, and
// written into the page between its marks, the elements with a `data-figure`
// attribute. Also the shape of the Activity answer's `telegram`, from which
// the command reads the bot's name, which is not a figure.
import { z } from "zod";

const usageSchema = z.array(z.object({ costUsd: z.number() }));

export const totalsSchema = z.object({
	usage: usageSchema,
	itemsDone: z.number(),
	time: z.object({ workingMs: z.number(), defectWorkingMs: z.number() }),
	defects: z.array(z.object({ cause: z.string().optional() })),
	faultsCaught: z.number(),
	rows: z.array(z.object({ kind: z.string(), costUsd: z.number() })),
	rework: z.object({ usage: usageSchema, workingMs: z.number() }),
});

export const sessionsSchema = z.object({
	sessions: z.array(z.object({ state: z.string() })),
});

// The bot's name is there only while Telegram is connected.
export const activitySchema = z.object({
	telegram: z.object({ bot: z.string().optional() }),
});

export type TotalsAnswer = z.infer<typeof totalsSchema>;
export type SessionsAnswer = z.infer<typeof sessionsSchema>;

export const FIGURE_NAMES = [
	"sessions",
	"items-done",
	"spent",
	"working-time",
	"defects",
	"defects-with-cause",
	"faults-caught",
	"defect-time",
	"defect-cost",
	"rework-time",
	"rework-cost",
	"pictures-day",
	"figures-day",
] as const;

export type FigureName = (typeof FIGURE_NAMES)[number];
export type Figures = Readonly<Record<FigureName, string>>;

export type FigureChange = {
	readonly name: FigureName;
	readonly before: string;
	readonly after: string;
};

export type Answers = {
	readonly totals: TotalsAnswer;
	readonly sessions: SessionsAnswer;
	// The machine's own day, as YYYY-MM-DD.
	readonly day: string;
};

// The Activity page's picture shows sessions side by side.
export const LIVE_SESSIONS_NEEDED = 2;

const MS_PER_HOUR = 3_600_000;
const countFormat = new Intl.NumberFormat("en-US");
const hourFormat = new Intl.NumberFormat("en-US", {
	minimumFractionDigits: 1,
	maximumFractionDigits: 1,
});

export function figuresOf({ totals, sessions, day }: Answers): Figures {
	return {
		sessions: countText(sessions.sessions.length),
		"items-done": countText(totals.itemsDone),
		spent: moneyText(costOf(totals.usage)),
		"working-time": hourText(totals.time.workingMs),
		defects: countText(totals.defects.length),
		"defects-with-cause": countText(
			totals.defects.filter((defect) => defect.cause !== undefined).length,
		),
		"faults-caught": countText(totals.faultsCaught),
		"defect-time": hourText(totals.time.defectWorkingMs),
		"defect-cost": moneyText(
			costOf(totals.rows.filter((row) => row.kind === "defect")),
		),
		"rework-time": hourText(totals.rework.workingMs),
		"rework-cost": moneyText(costOf(totals.rework.usage)),
		"pictures-day": day,
		"figures-day": day,
	};
}

function costOf(entries: readonly { costUsd: number }[]): number {
	return entries.reduce((sum, entry) => sum + entry.costUsd, 0);
}

function countText(count: number): string {
	return countFormat.format(count);
}

// Whole dollars, a half rounded up.
function moneyText(usd: number): string {
	return `$${countText(Math.round(usd))}`;
}

function hourText(ms: number): string {
	return `${hourFormat.format(ms / MS_PER_HOUR)} h`;
}

export function requireLiveSessions(answer: SessionsAnswer): void {
	const live = answer.sessions.filter((session) => session.state === "live");
	if (live.length < LIVE_SESSIONS_NEEDED) {
		throw new Error(
			`${live.length} of the sessions are live, and the Activity page's picture needs ${LIVE_SESSIONS_NEEDED}; run it again while ${LIVE_SESSIONS_NEEDED} sessions are at work.`,
		);
	}
}

export type WrittenPage = {
	readonly html: string;
	readonly changes: readonly FigureChange[];
};

// Changes the text of each marked element and no other byte of the page.
export function writeFigures(html: string, figures: Figures): WrittenPage {
	let written = html;
	const changes: FigureChange[] = [];
	for (const name of FIGURE_NAMES) {
		const mark = markOf(written, name);
		const text = figures[name];
		written = `${written.slice(0, mark.textStart)}${text}${written.slice(mark.textEnd)}`;
		if (mark.text !== text) {
			changes.push({ name, before: mark.text, after: text });
		}
	}
	return { html: written, changes };
}

type Mark = {
	readonly text: string;
	readonly textStart: number;
	readonly textEnd: number;
};

function markOf(html: string, name: FigureName): Mark {
	const attribute = `data-figure="${name}"`;
	const times = html.split(attribute).length - 1;
	if (times !== 1) {
		throw new Error(
			`The page has the mark ${attribute} ${times} times, and it needs it once; leave it once in site/index.html, around the figure alone.`,
		);
	}
	const found = new RegExp(`<[^>]*\\s${attribute}[^>]*>([^<]*)</`, "d").exec(
		html,
	);
	const textIndices = found?.indices?.[1];
	if (found?.[1] === undefined || textIndices === undefined) {
		throw new Error(
			`The mark ${attribute} holds more than text; leave only the figure inside it.`,
		);
	}
	const [textStart, textEnd] = textIndices;
	return { text: found[1], textStart, textEnd };
}
