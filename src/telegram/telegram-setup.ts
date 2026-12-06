import type { ConnectionReading } from "./connection.ts";

// Reads the connection anew each time it is asked, so that a connection made
// or removed meanwhile needs no restart.
export interface ConnectionReader {
	read(): ConnectionReading;
}

// What the API is handed to reach Telegram: the reader of the connection's
// file, and the address of Telegram.
export type TelegramSetup = {
	readonly connectionFile: ConnectionReader;
	readonly apiUrl: string;
};

// For an API that is handed nothing. With no connection Telegram is never
// called, so the address is never used.
export const NOTHING_CONNECTED: TelegramSetup = {
	connectionFile: { read: () => ({ kind: "not connected" }) },
	apiUrl: "",
};
