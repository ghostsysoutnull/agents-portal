import { type Html, html } from "./html.ts";
import { projectPath } from "./project-paths.ts";

// The box that searches the project, and its button. The text is the search
// as given, empty when there is none.
export function searchForm(project: string, text: string): Html {
	return html`<form class="search" method="get" action="${projectPath(project)}">
<input type="search" name="search" value="${text}" aria-label="Search this project" placeholder="Words of a work item, a note or a handoff">
<button type="submit">Search</button>
</form>`;
}
