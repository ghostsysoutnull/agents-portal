// The rows of a table's body, each as the text of its cells, without their
// markup.
export function bodyRowsOf(markup: string): string[][] {
	const body = /<tbody>([\s\S]*)<\/tbody>/.exec(markup);
	return (body?.[1] ?? "")
		.split("</tr>")
		.filter((row) => row.trim() !== "")
		.map((row) =>
			row
				.trim()
				.split(/<\/td><td[^>]*>/)
				.map(textOf),
		);
}

function textOf(cell: string): string {
	return cell.replace(/<[^>]*>/g, "").trim();
}
