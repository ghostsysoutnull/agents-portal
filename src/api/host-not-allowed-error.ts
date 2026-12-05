export class HostNotAllowedError extends Error {
	constructor(host: string, allowedHosts: readonly string[]) {
		super(
			`The host ${host} is not the portal's own: call the portal at ${allowedHosts.join(" or ")}.`,
		);
	}
}
