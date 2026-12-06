import { type Html, html } from "./html.ts";

// A few lines of script that turn Telegram when a button of the Telegram line
// is clicked: they send the turn to the API, then show the page as it is
// then, with the function of selfUpdate(). They listen on the whole page,
// because the button is replaced at each update. While a call is under way a
// click sends nothing, and every button of the switch is disabled, also one
// that an update brings in. Without the script the button does nothing.
export function telegramSwitchScript(): Html {
	return html`<script>
const SWITCH_BUTTON = "button[data-telegram-address][data-telegram-on]";
let isTurning = false;
function disableSwitchWhileTurning(page) {
	if (!isTurning) {
		return;
	}
	for (const button of page.querySelectorAll(SWITCH_BUTTON)) {
		button.disabled = true;
	}
}
async function turnTelegram(event) {
	const button = event.target.closest(SWITCH_BUTTON);
	if (button === null || isTurning) {
		return;
	}
	isTurning = true;
	button.disabled = true;
	// Whatever the call answers, or if nothing answers, the page then shows
	// the switch as it stands.
	await fetch(button.dataset.telegramAddress, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ on: button.dataset.telegramOn === "true" }),
	}).catch(() => undefined);
	isTurning = false;
	await showPageAsItIsNow();
}
newPageSteps.push(disableSwitchWhileTurning);
document.addEventListener("click", turnTelegram);
</script>`;
}
