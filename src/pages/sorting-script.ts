import { type Html, html } from "./html.ts";

// A few lines of script that make each table of the Quality page sort by a
// click on a column's title: the first click from small to large, the second
// from large to small, the third back to the page's own order. Another title
// starts again. A cell is sorted by the value the page gives it from the
// answer, a number in data-sort and a word in data-sort-word; a cell
// with none goes last whichever way, a column with none in any row is left
// alone, and a row with
// data-bottom stays at the bottom. The script adds the marks and the pointer,
// so without it the tables are plain tables. Nothing is kept across reloads.
export function sortingScript(): Html {
	return html`<script>
const ASCENDING = 1;
const DESCENDING = -1;
const PAGE_ORDER = 0;
const ARROWS = { [ASCENDING]: "▲", [DESCENDING]: "▼", [PAGE_ORDER]: "↕" };
function sortValueOf(cell) {
	const { sort, sortWord } = cell?.dataset ?? {};
	return sort === undefined ? (sortWord ?? null) : Number(sort);
}
function compareValues(one, other) {
	if (typeof one === "number" && typeof other === "number") {
		return one - other;
	}
	return String(one).localeCompare(String(other));
}
function rowsSortedBy(rows, column, direction) {
	return rows.toSorted((one, other) => {
		const oneValue = sortValueOf(one.cells[column]);
		const otherValue = sortValueOf(other.cells[column]);
		if (oneValue === null || otherValue === null) {
			return (oneValue === null) - (otherValue === null);
		}
		return direction * compareValues(oneValue, otherValue);
	});
}
function directionAfterClick(sorted, column) {
	if (sorted.column !== column) {
		return ASCENDING;
	}
	return sorted.direction === ASCENDING ? DESCENDING : sorted.direction === DESCENDING ? PAGE_ORDER : ASCENDING;
}
function showSorted(titles, arrows, sorted) {
	titles.forEach((title, column) => {
		if (arrows[column] === null) {
			return;
		}
		const isSorted = column === sorted.column && sorted.direction !== PAGE_ORDER;
		title.classList.toggle("sorted", isSorted);
		arrows[column].textContent = ARROWS[isSorted ? sorted.direction : PAGE_ORDER];
	});
}
function hasValues(rows, column) {
	return rows.some((row) => sortValueOf(row.cells[column]) !== null);
}
function addArrow(title) {
	const arrow = document.createElement("span");
	arrow.className = "arrow";
	arrow.textContent = ARROWS[PAGE_ORDER];
	title.classList.add("sortable");
	title.title = "Sort by " + title.textContent.trim();
	title.append(arrow);
	return arrow;
}
function makeSortable(table) {
	const body = table.tBodies[0];
	const rows = [...body.rows];
	const bottom = rows.filter((row) => row.dataset.bottom !== undefined);
	const inPageOrder = rows.filter((row) => row.dataset.bottom === undefined);
	if (inPageOrder.length < 2) {
		return;
	}
	const titles = [...table.tHead.rows[0].cells];
	const arrows = titles.map((title, column) => hasValues(inPageOrder, column) ? addArrow(title) : null);
	const sorted = { column: -1, direction: PAGE_ORDER };
	titles.forEach((title, column) => arrows[column] && title.addEventListener("click", () => {
		sorted.direction = directionAfterClick(sorted, column);
		sorted.column = column;
		showSorted(titles, arrows, sorted);
		const order = sorted.direction === PAGE_ORDER ? inPageOrder : rowsSortedBy(inPageOrder, column, sorted.direction);
		body.append(...order, ...bottom);
	}));
}
function makeTablesSortable() {
	document.querySelectorAll(".quality table").forEach(makeSortable);
}
document.addEventListener("DOMContentLoaded", makeTablesSortable);
</script>`;
}
