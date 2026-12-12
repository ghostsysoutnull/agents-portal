// A portal of its own, put together as the real one is on a record of its
// own that starts empty and is held in memory, which the scenario calls.
export type SamplePortal = {
	// One call of the scenario, at its address with /api and its query.
	answer(address: string, init: RequestInit): Promise<Response>;
	// Closes its record, once the answers are kept.
	close(): void;
};

// Puts a sample portal together.
export type SamplePortalMaker = () => SamplePortal;
