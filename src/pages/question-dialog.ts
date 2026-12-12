import { type Html, html } from "./html.ts";
import { questionsAddress } from "./project-paths.ts";

// The id of the dialog, which its script finds it by.
export const QUESTION_DIALOG_ID = "q-dialog";

// How long an answered question's dialog stays before it closes, and how
// long its fading takes. The styles and the script both use them.
export const CLOSE_DELAY_MS = 3000;
export const CLOSE_FADE_MS = 350;

// The dialog over the Activity page in which a waiting question is opened
// and answered. It stands outside <main>, so the page's update leaves it as
// it is. Its script fills it, and shows the one line of its foot that fits
// the question. A project's questions are answered at its one address.
export function questionDialog(project: string): Html {
	return html`<dialog class="q-dialog" id="${QUESTION_DIALOG_ID}" data-questions-address="${questionsAddress(project)}">
${DIALOG_PARTS}
</dialog>`;
}

// The dialog over the Activity page of all projects, which has no one address
// for its questions: the page's data gives each question its own.
export function allProjectsQuestionDialog(): Html {
	return html`<dialog class="q-dialog" id="${QUESTION_DIALOG_ID}">
${DIALOG_PARTS}
</dialog>`;
}

const DIALOG_PARTS = html`<header><div><strong class="q-title"></strong> <span class="muted q-meta"></span></div><button type="button" class="q-close" aria-label="Close" title="Close">×</button></header>
<div class="q-body">
<div class="q-stale"><span class="q-stale-icon">⏱</span><div><strong class="q-stale-head"></strong><span class="muted q-stale-more"></span></div></div>
<div class="q-text"></div>
<p class="q-foot muted q-how" hidden>Click an option to answer. It goes to the session that asked, as if typed at its terminal.</p>
<p class="q-foot muted q-terminal" hidden>Answer at the terminal of <span class="q-session"></span>.</p>
<p class="q-gone" hidden>Question <span class="q-number"></span> is no longer open.</p>
<p class="q-outcome" hidden></p>
</div>
<div class="q-countdown" hidden></div>`;
