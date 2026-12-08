import { countText } from "./tokens-figure.ts";

// Such as "1 model request" or "1,000 model requests".
export function requestsText(requests: number): string {
	return `${countText(requests)} model ${requests === 1 ? "request" : "requests"}`;
}
