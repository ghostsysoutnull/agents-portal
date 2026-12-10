import assert from "node:assert/strict";
import { test } from "node:test";
import { Portal } from "../api/portal.ts";
import { bodyRowsOf } from "./table-rows.ts";

const MORE_THAN_TWENTY = 25;
const RECENT_SESSIONS_SHOWN = 20;

const ALL_SESSIONS_LINK =
	'<p class="small all-link"><a href="/projects/AP/sessions">All sessions</a></p>';

// The Project page's panel Recent sessions, up to the panel's end.
async function recentSessionsOf(portal: Portal): Promise<string> {
	const { text } = await portal.getPage("/projects/AP");
	const start = text.indexOf("<h2>Recent sessions</h2>");
	return text.slice(start, text.indexOf("</section>", start));
}

// A portal with the project AP and so many sessions, all opened at noon.
async function portalWithSessions(count: number): Promise<Portal> {
	const portal = new Portal();
	await portal.post("/projects", { key: "AP", name: "Agents Portal" });
	for (let session = 1; session <= count; session++) {
		await portal.post("/projects/AP/lead", { agent: "Claude Code" });
	}
	return portal;
}

test("a project with no session has no link to all sessions", async () => {
	const portal = await portalWithSessions(0);

	const recent = await recentSessionsOf(portal);

	assert.match(recent, /No sessions yet\./);
	assert.doesNotMatch(recent, /All sessions/);
});

test("with one session, Recent sessions ends with the link All sessions under its table", async () => {
	const portal = await portalWithSessions(1);

	const recent = await recentSessionsOf(portal);

	assert.ok(recent.endsWith(`</table>\n${ALL_SESSIONS_LINK}\n</div>`), recent);
});

test("with more than twenty sessions, Recent sessions keeps twenty rows and ends with the link", async () => {
	const portal = await portalWithSessions(MORE_THAN_TWENTY);

	const recent = await recentSessionsOf(portal);

	assert.equal(bodyRowsOf(recent).length, RECENT_SESSIONS_SHOWN);
	assert.ok(recent.endsWith(`</table>\n${ALL_SESSIONS_LINK}\n</div>`));
});
