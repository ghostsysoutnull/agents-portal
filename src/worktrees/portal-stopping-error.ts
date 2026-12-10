// The portal stops the scripts it runs, and starts none.
export class PortalStoppingError extends Error {
	constructor() {
		super("The portal is stopping.");
	}
}
