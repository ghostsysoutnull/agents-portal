import { COPIED_BOX } from "./answer-part.ts";
import { Html } from "./html.ts";

// How long a button that copied says so.
export const COPIED_SHOWN_FOR = Temporal.Duration.from({ milliseconds: 1500 });

// The script of the buttons that copy, on the page of pages and API. One
// listener on the whole page finds them by their data: a button copies its
// text, with where the portal answers, read from the page's own address, put
// before the address inside it; or, beside an answer, the part of the box
// under its label that holds the body. A browser that refuses the clipboard is
// asked once more through a hidden text box. The button then reads "Copied",
// or "Not copied", and a mark shows a tick or a cross, for a moment. Without
// the script the buttons do nothing.
export function copyScript(): Html {
	return new Html(`<script>
const COPIED_SHOWN_MS = ${COPIED_SHOWN_FOR.total("milliseconds")};
function copiedTextOf(button) {
	const { dataset } = button;
	if (dataset.copyBox !== undefined) {
		return boxTextOf(button);
	}
	const address = dataset.copyAddress === undefined ? "" : location.origin + dataset.copyAddress;
	return (dataset.copyStart ?? "") + address + (dataset.copyEnd ?? "");
}
function boxTextOf(button) {
	const box = button.parentElement.nextElementSibling;
	return box.querySelector(".${COPIED_BOX}").textContent;
}
async function copyText(text) {
	try {
		await navigator.clipboard.writeText(text);
		return true;
	} catch {
		return copyThroughTextBox(text);
	}
}
function copyThroughTextBox(text) {
	const box = document.createElement("textarea");
	box.value = text;
	box.style.position = "fixed";
	box.style.opacity = "0";
	document.body.append(box);
	box.select();
	try {
		return document.execCommand("copy");
	} catch {
		return false;
	} finally {
		box.remove();
	}
}
function showOutcome(button, copied) {
	const isMark = button.classList.contains("icon");
	const shown = button.innerHTML;
	button.dataset.showing = "";
	if (isMark) {
		button.textContent = copied ? "\\u2713" : "\\u2717";
	} else {
		button.textContent = copied ? "Copied" : "Not copied";
	}
	button.classList.add(copied ? "copied" : "failed");
	setTimeout(() => {
		button.innerHTML = shown;
		delete button.dataset.showing;
		button.classList.remove("copied", "failed");
	}, COPIED_SHOWN_MS);
}
async function copyOnClick(event) {
	const button = event.target.closest("button.copy");
	if (button === null || button.dataset.showing !== undefined) {
		return;
	}
	showOutcome(button, await copyText(copiedTextOf(button)));
}
document.addEventListener("click", copyOnClick);
</script>`);
}
