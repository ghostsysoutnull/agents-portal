import { Html } from "./html.ts";
import { NAME_BOX_ID } from "./new-worktree-panel.ts";

// How long the Worktrees page waits for a change's answer: a minute more
// than the portal lets the script run.
export const WORKTREE_CALL_WAIT = Temporal.Duration.from({ minutes: 16 });

// The id of the place above the table where the page says what was done.
export const SAID_ID = "wt-said";

// The script of the Worktrees page's buttons. One listener on the whole page
// finds them by their data: a button with an address calls it, Remove opens
// the box beside it, and Keep it closes that box. While a call is under way,
// its place says "Working, this can take a minute" and every button of the
// page is greyed; a call with no answer after the page's wait, or that the
// browser gives up on, says that the portal has not answered. After an
// answer the page loads again, and says once what was done, or the refusal
// under the button that was clicked: the line is kept in the tab's own
// storage across the one reload, shown, and forgotten. Without the script
// the buttons do nothing.
export function worktreeChangesScript(project: string): Html {
	return new Html(`<script>
const CALL_WAIT_MS = ${WORKTREE_CALL_WAIT.total("milliseconds")};
const SAID_KEY = ${JSON.stringify(`worktrees-said:${project}`)};
const NAME_BOX_ID = "${NAME_BOX_ID}";
const SAID_ID = "${SAID_ID}";
const WORKING_LINE = "Working, this can take a minute";
const NO_ANSWER_LINE = "The portal has not answered. Reload to see how it stands.";
// The lines of what a 200 did, as kept: the line, the start command after a
// making, the warning, and whether the steps failed with their last lines.
function doneOf(action, answer) {
	return {
		line: doneLineOf(action, answer),
		command: action === "make" ? answer.worktree.startCommand : undefined,
		warning: answer.warning,
		stepsFailed: answer.steps === "failed",
		stepsOutput: answer.stepsOutput,
	};
}
function doneLineOf(action, answer) {
	if (action === "make") {
		const made = "Made the worktree " + answer.worktree.name + ".";
		return answer.worktree.startCommand === undefined ? made : made + " Start a session there with:";
	}
	if (action === "bring-up-to-date") {
		const name = answer.worktree.name;
		if (answer.from === answer.to) {
			return "The worktree " + name + " was up to date already, at " + answer.to + ".";
		}
		return "Brought the worktree " + name + " up to date, from " + answer.from + " to " + answer.to + ".";
	}
	return "Removed the worktree " + answer.removed.name + " and its branch " + answer.removed.branch + ".";
}
// What is kept for after the reload: what was done, or the refusal with the
// place of the button that was clicked; undefined when nothing answered.
function keptOf(action, place, { ok, answer }) {
	if (ok) {
		return { done: doneOf(action, answer) };
	}
	return typeof answer?.refusal === "string" ? { refusal: answer.refusal, place } : undefined;
}
// The call's end: whether it was a 200 and what it answered, or undefined
// when nothing answered within the page's wait.
async function endOfCall(address, body) {
	const limit = new AbortController();
	const timer = setTimeout(() => limit.abort(), CALL_WAIT_MS);
	try {
		const response = await fetch(address, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(body),
			signal: limit.signal,
		});
		return { ok: response.ok, answer: await response.json() };
	} catch {
		return undefined;
	} finally {
		clearTimeout(timer);
	}
}
function bodyOf(button) {
	if (button.dataset.wtAction !== "make") {
		return { where: "page" };
	}
	return { name: document.getElementById(NAME_BOX_ID).value, where: "page" };
}
function greyEveryButton() {
	for (const control of document.querySelectorAll("button, input")) {
		control.disabled = true;
	}
}
function newPart(tag, className, text) {
	const part = document.createElement(tag);
	part.className = className;
	part.textContent = text;
	return part;
}
function addLine(place, text, colour) {
	const line = newPart("span", "why small " + colour, text);
	place.append(line);
	return line;
}
async function change(button) {
	const place = button.closest("[data-wt-place]");
	const action = button.dataset.wtAction;
	button.closest("dialog")?.close();
	const body = bodyOf(button);
	greyEveryButton();
	const working = addLine(place, WORKING_LINE, "muted");
	const end = await endOfCall(button.dataset.wtAddress, body);
	const kept = end === undefined ? undefined : keptOf(action, place.dataset.wtPlace, end);
	if (kept === undefined) {
		working.textContent = NO_ANSWER_LINE;
		working.className = "why small amber";
		return;
	}
	sessionStorage.setItem(SAID_KEY, JSON.stringify(kept));
	location.reload();
}
function act(target) {
	const caller = target.closest?.("button[data-wt-address]");
	if (caller && !caller.disabled) {
		return change(caller);
	}
	target.closest?.("button[data-wt-opens]")?.closest("[data-wt-place]").querySelector("dialog").showModal();
	target.closest?.("button[data-wt-closes]")?.closest("dialog").close();
}
// Enter in the box for the name makes the worktree, as "Make it" does.
// Another form is left to the browser.
function makeOnEnter(event) {
	const maker = event.target.querySelector("button[data-wt-address]");
	if (maker) {
		event.preventDefault();
		act(maker);
	}
}
function findPlace(name) {
	return [...document.querySelectorAll("[data-wt-place]")].find((place) => place.dataset.wtPlace === name);
}
function showDone({ line, command, warning, stepsFailed, stepsOutput }) {
	const said = document.getElementById(SAID_ID);
	said.append(newPart("p", "green", line));
	if (command !== undefined) {
		const shown = newPart("p", "", "");
		shown.append(newPart("code", "", command));
		said.append(shown);
	}
	if (warning !== undefined) {
		said.append(newPart("p", "amber", warning));
	}
	if (stepsFailed) {
		said.append(newPart("p", "amber", "Its steps failed:"));
		said.append(newPart("pre", "steps", stepsOutput ?? ""));
	}
}
// Under the button that was clicked, unless it is greyed with the same line
// under it already; above the table when its row is no longer there.
function showRefusal({ refusal, place }) {
	const shownAt = findPlace(place);
	if (shownAt === undefined) {
		document.getElementById(SAID_ID)?.append(newPart("p", "amber", refusal));
		return;
	}
	const isThere = [...shownAt.querySelectorAll(".why")].some((line) => line.textContent === refusal);
	if (!isThere) {
		addLine(shownAt, refusal, "amber");
	}
}
function showKeptOnce() {
	const kept = sessionStorage.getItem(SAID_KEY);
	if (kept === null) {
		return;
	}
	sessionStorage.removeItem(SAID_KEY);
	const { done, refusal, place } = JSON.parse(kept);
	if (done !== undefined) {
		showDone(done);
	} else {
		showRefusal({ refusal, place });
	}
}
document.addEventListener("click", (event) => act(event.target));
document.addEventListener("submit", makeOnEnter);
showKeptOnce();
</script>`);
}
