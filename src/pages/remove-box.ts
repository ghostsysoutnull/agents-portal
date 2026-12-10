import { type Html, html } from "./html.ts";
import { countText } from "./tokens-figure.ts";

export type RemoveBoxParts = {
	// The folder as the Folder column writes it.
	readonly folderText: string;
	readonly branch: string;
	readonly ignored: readonly string[] | null;
	readonly ignoredCount: number | null;
	// The API's address that removes it.
	readonly address: string;
};

// The box that Remove opens over the page, which asks first: the folder, the
// branch, and the entries git ignores there, which go with the folder, the
// first 10 and how many more. "Remove it" calls the address, and "Keep it"
// closes the box.
export function removeBox({
	folderText,
	branch,
	ignored,
	ignoredCount,
	address,
}: RemoveBoxParts): Html {
	return html`<dialog class="ask">
<header>Remove ${folderText} and its branch ${branch}?</header>
<div>
<p>No session works in it, nothing in it waits to be committed, and every commit of it is pushed.</p>
${ignoredPart(ignored ?? [], ignoredCount ?? 0)}<button type="button" autocomplete="off" class="remove" data-wt-action="remove" data-wt-address="${address}">Remove it</button> <button type="button" autocomplete="off" data-wt-closes>Keep it</button>
</div>
</dialog>`;
}

function ignoredPart(ignored: readonly string[], ignoredCount: number): Html {
	if (ignored.length === 0) {
		return html``;
	}
	const more = ignoredCount - ignored.length;
	const moreLine =
		more > 0
			? html`<li class="muted">and ${countText(more)} more</li>`
			: html``;
	return html`<p>These go with the folder. Git ignores them, so nothing else has them:</p>
<ul>${ignored.map((entry) => html`<li><code>${entry}</code></li>`)}${moreLine}</ul>
`;
}
