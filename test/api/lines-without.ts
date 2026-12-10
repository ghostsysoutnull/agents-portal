import {
	ADDRESS_LINES,
	type AddressLine,
	type AddressLines,
} from "../../src/api/address-lines.ts";

// The portal's own table of lines with the given lines left out, each named
// by its method and its path as the code has them, a page's with GET.
export function linesWithout(...left: readonly string[]): AddressLines {
	const kept = ({ method, path }: Pick<AddressLine, "method" | "path">) =>
		!left.includes(`${method} ${path}`);
	return {
		pages: ADDRESS_LINES.pages.filter(({ path }) =>
			kept({ method: "GET", path }),
		),
		api: ADDRESS_LINES.api.map(({ group, lines }) => ({
			group,
			lines: lines.filter(kept),
		})),
		others: ADDRESS_LINES.others.filter(kept),
	};
}
