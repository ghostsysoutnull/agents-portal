// How a session is written in a text: its number, then its name between
// quotation marks, such as session 37 "telegram answers". With no name, the
// number alone: session 37.
export function writeSession(session: number, name?: string): string {
	return name === undefined
		? `session ${session}`
		: `session ${session} "${name}"`;
}
