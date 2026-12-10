// What GET /addresses answers, as the page of pages and API reads it: each
// address is written as the docs write it, such as /api/projects/{project}.

export type AddressMethod = "GET" | "POST";

export type PageAddressAnswer = {
	readonly name: string;
	readonly address: string;
	readonly what: string;
};

export type NoLineAnswer = {
	readonly method: AddressMethod;
	readonly address: string;
};

export type AddressAnswer = NoLineAnswer & {
	readonly what: string;
	readonly needsQuery?: string;
};

export type GroupAnswer = {
	readonly group: string;
	readonly addresses: readonly AddressAnswer[];
};

export type AddressesAnswer = {
	readonly asOf: string;
	readonly pages: readonly PageAddressAnswer[];
	readonly api: readonly GroupAnswer[];
	readonly others: readonly AddressAnswer[];
	readonly noLine: readonly NoLineAnswer[];
};
