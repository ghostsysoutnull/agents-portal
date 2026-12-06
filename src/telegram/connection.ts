// The portal's connection to Telegram: the bot's key, the chat with the human,
// the bot's user name without the "@", and the human's account as connect
// showed it.
export type Connection = {
	readonly token: string;
	readonly chat: number;
	readonly bot: string;
	readonly account: string;
};

export type ConnectionReading =
	| { readonly kind: "connected"; readonly connection: Connection }
	| { readonly kind: "not connected" }
	| { readonly kind: "cannot be read"; readonly reason: string };

// Never the key: this text is printed.
export function connectionText({ bot, account }: Connection): string {
	return `@${bot}, in the chat with ${account}`;
}
