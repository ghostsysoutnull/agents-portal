const PROJECT_LINES: Readonly<Record<string, string>> = {
	AP: "AP · Agents Portal",
	XY: "XY · Another project",
	NW: "NW · A new project",
};

// The text of a message for what happens in a project, as the words come
// before their styles: the project's line first, and each block of lines
// after a blank line.
export function whatHappenedIn(
	project: string,
	...blocks: readonly string[]
): string {
	return [PROJECT_LINES[project], ...blocks].join("\n\n");
}

// The same for AP, Agents Portal.
export function whatHappened(...blocks: readonly string[]): string {
	return whatHappenedIn("AP", ...blocks);
}
