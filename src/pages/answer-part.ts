import type { SamplePortalAnswer } from "./addresses-answer.ts";
import { copyBoxButton } from "./copy-buttons.ts";
import { type Html, html } from "./html.ts";
import { indentedJsonOf } from "./indented-json.ts";

// The part of the box that its button copies, which the page's script finds.
export const COPIED_BOX = "copied-box";

// "Its answer", under the request of a sample: the status on a line of its
// own, then the body as JSON, or the text of an answer that is no JSON, in a
// box that scrolls. Its button copies the body, without the status, from the
// box: the page holds the answer once.
export function answerPart({ status, body, text }: SamplePortalAnswer): Html {
	const shown = text ?? indentedJsonOf(body);
	const copy = copyBoxButton("Copy", "Copy the answer");
	return html`<div class="takes-label">Its answer ${copy}</div><pre class="request answer">${String(status)}\n<span class="${COPIED_BOX}">${shown}</span></pre>`;
}
