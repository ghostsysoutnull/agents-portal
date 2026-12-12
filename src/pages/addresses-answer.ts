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

// A row of the table of what an address takes, such as itemsDone[].item.
export type FieldAnswer = {
	readonly name: string;
	readonly fits: string;
	readonly values?: readonly unknown[];
	readonly needed: boolean;
	readonly rule?: string;
};

// A query or a body an address takes.
export type TakenPartAnswer = {
	readonly fields: readonly FieldAnswer[];
	readonly rules: readonly string[];
};

export type TakesAnswer = {
	readonly query?: TakenPartAnswer;
	readonly body?: TakenPartAnswer;
};

// The query and the body a call sent, each only when the address takes it,
// and the address with every part filled, as the sample portal was called.
export type SampleAnswer = {
	readonly address?: string;
	readonly query?: Readonly<Record<string, unknown>>;
	readonly body?: unknown;
};

// What the sample portal answered: the JSON, or the text of an answer that
// is no JSON.
export type SamplePortalAnswer = {
	readonly status: number;
	readonly body?: unknown;
	readonly text?: string;
};

export type AddressAnswer = NoLineAnswer & {
	readonly what: string;
	readonly needsQuery?: string;
	// Only for an address of the API that names what it takes.
	readonly takes?: TakesAnswer;
	// Only for an address of the API that takes something, or that the
	// scenario called.
	readonly sample?: SampleAnswer;
	// Only for an address of the API that the scenario called.
	readonly answer?: SamplePortalAnswer;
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
