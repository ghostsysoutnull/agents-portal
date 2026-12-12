import { type Html, html } from "./html.ts";

// What a button copies: a text, with an address of the portal inside it when
// it has one. The page's script puts where the portal answers, which only
// the browser knows, before the address.
export type CopiedText = {
	readonly start?: string;
	readonly address?: string;
	readonly end?: string;
};

// Two squares, one over the other.
const COPY_MARK = html`<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><rect x="5" y="5" width="9" height="9" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M11 5V3.5A1.5 1.5 0 0 0 9.5 2h-6A1.5 1.5 0 0 0 2 3.5v6A1.5 1.5 0 0 0 3.5 11H5" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>`;

const COPY_ADDRESS_TITLE = "Copy the address";

// The mark after an address, which copies the whole address.
export function copyMark(address: string): Html {
	return html`<button type="button" class="copy icon"${copiedAttributes({ address })} title="${COPY_ADDRESS_TITLE}" aria-label="${COPY_ADDRESS_TITLE}">${COPY_MARK}</button>`;
}

// A button with its label, such as "Copy body".
export function copyButton(
	label: string,
	title: string,
	copied: CopiedText,
): Html {
	return html`<button type="button" class="copy"${copiedAttributes(copied)} title="${title}">${label}</button>`;
}

// A button that copies the text of the box its label stands over, which the
// page then holds once.
export function copyBoxButton(label: string, title: string): Html {
	return html`<button type="button" class="copy" data-copy-box="" title="${title}">${label}</button>`;
}

export function copyAddressButton(address: string): Html {
	return copyButton("Copy address", COPY_ADDRESS_TITLE, { address });
}

function copiedAttributes({ start, address, end }: CopiedText): Html {
	return html`${attributeOf("data-copy-start", start)}${attributeOf("data-copy-address", address)}${attributeOf("data-copy-end", end)}`;
}

function attributeOf(name: string, value: string | undefined): Html {
	return value === undefined ? html`` : html` ${name}="${value}"`;
}
