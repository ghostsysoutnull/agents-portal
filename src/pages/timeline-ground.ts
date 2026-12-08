import type { Html } from "./html.ts";
import type { TimeText } from "./time-text.ts";
import type { TimelineScale } from "./timeline-scale.ts";

// A run reports while its last report is no older than three of the page's
// updates.
export const REPORTING_MS = 15_000;

// What came since the last update, about 5 seconds ago, is new, and flashes.
export const NEW_MS = 6_000;

// What every part of the panel is laid on: the project, how times are
// written, the window laid on the width, and the thin lines of the clock times.
export type TimelineGround = {
	readonly project: string;
	readonly times: TimeText;
	readonly scale: TimelineScale;
	readonly stepMs: number;
	readonly modelsHidden: boolean;
	readonly tickLines: Html;
};
