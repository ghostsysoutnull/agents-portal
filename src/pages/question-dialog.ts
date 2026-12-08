import { type Html, html } from "./html.ts";
import { questionsAddress } from "./project-paths.ts";

// The id of the dialog, which its script finds it by.
export const QUESTION_DIALOG_ID = "q-dialog";

// The dialog over the Activity page in which a waiting question is opened
// and answered. It stands outside <main>, so the page's update leaves it as
// it is. Its script fills it, and shows the one line of its foot that fits
// the question.
export function questionDialog(project: string): Html {
	return html`<dialog class="q-dialog" id="${QUESTION_DIALOG_ID}" data-questions-address="${questionsAddress(project)}">
<header><div><strong class="q-title"></strong> <span class="muted q-meta"></span></div><button type="button" class="q-close" aria-label="Close" title="Close">×</button></header>
<div class="q-body">
<div class="q-text"></div>
<p class="q-foot muted q-how" hidden>Click an option to answer. It goes to the session that asked, as if typed at its terminal.</p>
<p class="q-foot muted q-terminal" hidden>Answer at the terminal of session <span class="q-session"></span>.</p>
<p class="q-gone" hidden>Question <span class="q-number"></span> is no longer open.</p>
<p class="q-outcome" hidden></p>
</div>
</dialog>`;
}
