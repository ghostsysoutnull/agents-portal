// What GET /api/help/{page} answers, as the page reads it.
export type HelpPageAnswer = {
	readonly name: string;
	readonly title: string;
	readonly text: string;
};

export type HelpListEntry = {
	readonly name: string;
	readonly title: string;
};

export type HelpAnswer = {
	readonly page: HelpPageAnswer;
	readonly pages: readonly HelpListEntry[];
};
