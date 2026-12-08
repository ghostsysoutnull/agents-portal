// Telegram cannot be turned on for a project while the portal has no
// connection: a file that is not there, or one that cannot be read.
export class TelegramNotConnectedError extends Error {
	constructor() {
		super(
			'Telegram is not connected. Connect it with "bash tools/telegram.sh connect", from any folder of the repository.',
		);
		this.name = "TelegramNotConnectedError";
	}
}
