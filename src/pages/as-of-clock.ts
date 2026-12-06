import { clockHtml } from "./clock-html.ts";
import { type Html, html } from "./html.ts";
import type { TimeText } from "./time-text.ts";

const NOT_UPDATING =
	"This page does not update itself. Reload to see it as it is now.";

// When the page was loaded, as the head of the Project page and of the Slice
// page show it: an amber clock, and what to do to see it now.
export function asOfClock(times: TimeText, asOf: string): Html {
	return html`<div class="freshness asof" title="${NOT_UPDATING}"><span class="muted">As of</span> ${clockHtml(times.clockTime(asOf), "time")} <span class="muted small">· reload to see it now</span></div>`;
}
