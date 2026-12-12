// The methods of the addresses the page of pages and API lists.
export type AddressMethod = "GET" | "POST";

// Each line names its route by the method and the path as the code has them,
// such as /api/projects/:project/items.

// A page, which answers GET.
export type PageLine = {
	readonly path: string;
	readonly name: string;
	readonly what: string;
};

export type AddressLine = {
	readonly method: AddressMethod;
	readonly path: string;
	readonly what: string;
	// The query without which the address refuses a call with 400.
	readonly needsQuery?: string;
};

export type GroupLines = {
	readonly group: string;
	readonly lines: readonly AddressLine[];
};

// A line of text for every address the portal answers at, in the order the
// page shows them.
export type AddressLines = {
	readonly pages: readonly PageLine[];
	readonly api: readonly GroupLines[];
	// The addresses for agents and Claude Code, outside the API.
	readonly others: readonly AddressLine[];
};

const PROJECT = "/api/projects/:project";
const ITEM = `${PROJECT}/items/:item`;

export const ADDRESS_LINES: AddressLines = {
	pages: [
		{ path: "/", name: "Projects", what: "Every project and how it stands." },
		{
			path: "/activity",
			name: "Activity of all projects",
			what: "What is happening now in every project: a timeline of the live sessions, each project's together, and how fast they spend.",
		},
		{
			path: "/projects/:project",
			name: "Project",
			what: "Where one project stands: its sessions, its last handoff, its slices, epics and work items, and the search.",
		},
		{
			path: "/projects/:project/activity",
			name: "Activity",
			what: "What happens in a project now: the live sessions on a timeline, the work under way and the feed. It updates itself.",
		},
		{
			path: "/projects/:project/totals",
			name: "Quality",
			what: "Cost, time, defects and faults caught, by kind of work, model and agent, and the retrospectives.",
		},
		{
			path: "/projects/:project/worktrees",
			name: "Worktrees",
			what: "Each folder of the project's clone, with its branch and the sessions at work in it.",
		},
		{
			path: "/projects/:project/sessions",
			name: "Sessions",
			what: "Every session of a project: how each ended, its cost and its working time.",
		},
		{
			path: "/projects/:project/items/:item",
			name: "Item",
			what: "One work item: its texts, notes, findings and commits, its cost and time, and its history.",
		},
		{
			path: "/projects/:project/slices/:slice",
			name: "Slice",
			what: "One slice: its work items, how far it is, and its figures.",
		},
		{
			path: "/projects/:project/epics/:epic",
			name: "Epic",
			what: "One epic: its work items, how far it is, and its figures.",
		},
		{
			path: "/projects/:project/sessions/:session",
			name: "Session",
			what: "One session: its runs, its claims, its cost and time, and its handoff.",
		},
		{
			path: "/projects/:project/retrospectives/:retrospective",
			name: "Retrospective",
			what: "One retrospective: what it read, the kinds of fault, and its suggestions.",
		},
		{ path: "/api", name: "Pages and API", what: "This page." },
		{
			path: "/help",
			name: "Help",
			what: "Leads to the first help page, which tells a human what the portal brings to a project.",
		},
		{
			path: "/help/:page",
			name: "Help page",
			what: "One help page: a short text for a human about one thing of the portal, with the list of the help pages beside it.",
		},
	],
	api: [
		{
			group: "Projects",
			lines: [
				{ method: "GET", path: "/api/projects", what: "All projects." },
				{ method: "POST", path: "/api/projects", what: "Creates a project." },
				{
					method: "GET",
					path: "/api/standings",
					what: "Every project with where it stands: its work items by status, its open defects, its live sessions and its last handoff.",
				},
				{
					method: "GET",
					path: "/api/activity",
					what: "The last minutes of the live sessions of every project, and how fast all projects and each project spend now.",
				},
				{
					method: "GET",
					path: PROJECT,
					what: "One project, with its work items counted by status.",
				},
				{
					method: "GET",
					path: `${PROJECT}/search`,
					what: "Searches the project's work items, notes and handoffs for a text.",
					needsQuery: "text",
				},
				{
					method: "GET",
					path: "/api/addresses",
					what: "Every address the portal answers at, with a line that says what each does.",
				},
			],
		},
		{
			group: "Sessions and handoffs",
			lines: [
				{
					method: "POST",
					path: `${PROJECT}/lead`,
					what: "Opens a session and returns the briefing.",
				},
				{
					method: "GET",
					path: `${PROJECT}/briefing`,
					what: "The briefing a lead would get, without opening a session.",
				},
				{
					method: "GET",
					path: `${PROJECT}/sessions`,
					what: "Every session: live, ended and dead, each with its cost and its working time.",
				},
				{
					method: "GET",
					path: `${PROJECT}/sessions/:session`,
					what: "One session: its runs, its claims, its cost and time, and its handoff.",
				},
				{
					method: "POST",
					path: `${PROJECT}/sessions/:session/handing-off`,
					what: "Records that the session's handoff has started.",
				},
				{
					method: "POST",
					path: `${PROJECT}/sessions/:session/handoff`,
					what: "Records the handoff and ends the session.",
				},
				{
					method: "POST",
					path: `${PROJECT}/sessions/:session/tool-call`,
					what: "Records the size of one call of an MCP tool.",
				},
				{
					method: "POST",
					path: "/api/context",
					what: "Takes the share of a session's context used from the status line script, and records it when it changes.",
				},
				{
					method: "GET",
					path: `${PROJECT}/handoffs`,
					what: "Every handoff, newest first.",
				},
			],
		},
		{
			group: "Work items",
			lines: [
				{
					method: "GET",
					path: `${PROJECT}/items`,
					what: "The work items, filtered by kind, status and text.",
				},
				{
					method: "POST",
					path: `${PROJECT}/items`,
					what: "Creates a work item of any kind, a defect included.",
				},
				{
					method: "GET",
					path: ITEM,
					what: "One work item: its detail, notes, history, cost and time, and for a defect its cause.",
				},
				{
					method: "POST",
					path: `${ITEM}/claim`,
					what: "Claims the work item for a session.",
				},
				{
					method: "POST",
					path: `${ITEM}/finish`,
					what: "Marks the work item done.",
				},
				{
					method: "POST",
					path: `${ITEM}/edit`,
					what: "Changes its title, description or kind.",
				},
				{ method: "POST", path: `${ITEM}/note`, what: "Adds a note." },
				{
					method: "POST",
					path: `${ITEM}/place`,
					what: "Places the work item in a slice or in an epic, moves it, or takes it out.",
				},
				{
					method: "POST",
					path: `${ITEM}/archive`,
					what: "Archives the work item.",
				},
				{
					method: "POST",
					path: `${ITEM}/restore`,
					what: "Brings an archived work item back.",
				},
				{
					method: "POST",
					path: `${ITEM}/release`,
					what: "Ends the claim on the work item.",
				},
				{
					method: "POST",
					path: `${ITEM}/cause`,
					what: "Records or corrects a defect's cause.",
				},
				{
					method: "POST",
					path: `${PROJECT}/order`,
					what: "Puts the work items it names first in the open work.",
				},
				{
					method: "POST",
					path: `${ITEM}/finding`,
					what: "Records a review finding on the work item.",
				},
				{
					method: "POST",
					path: `${ITEM}/findings/:number/reject`,
					what: "Rejects a finding that was recorded as a fault.",
				},
				{
					method: "POST",
					path: `${ITEM}/findings/:number/withdraw`,
					what: "Withdraws a finding that was recorded by mistake.",
				},
			],
		},
		{
			group: "Slices",
			lines: [
				{
					method: "GET",
					path: `${PROJECT}/slices`,
					what: "The project's slices in their order, each with its state and its counts.",
				},
				{
					method: "POST",
					path: `${PROJECT}/slices`,
					what: "Creates a slice.",
				},
				{
					method: "GET",
					path: `${PROJECT}/slices/:number`,
					what: "One slice: its detail, work items, figures and history.",
				},
				{
					method: "POST",
					path: `${PROJECT}/slices/:number/edit`,
					what: "Changes its title or description.",
				},
				{
					method: "POST",
					path: `${PROJECT}/slices/:number/archive`,
					what: "Archives the slice.",
				},
				{
					method: "POST",
					path: `${PROJECT}/slices/:number/restore`,
					what: "Brings an archived slice back.",
				},
				{
					method: "POST",
					path: `${PROJECT}/slice-order`,
					what: "Sets the order of the slices.",
				},
			],
		},
		{
			group: "Epics",
			lines: [
				{
					method: "GET",
					path: `${PROJECT}/epics`,
					what: "The project's epics, each with its state and its counts.",
				},
				{
					method: "POST",
					path: `${PROJECT}/epics`,
					what: "Creates an epic.",
				},
				{
					method: "GET",
					path: `${PROJECT}/epics/:number`,
					what: "One epic: its detail, work items, figures and history.",
				},
				{
					method: "POST",
					path: `${PROJECT}/epics/:number/edit`,
					what: "Changes its title or description.",
				},
				{
					method: "POST",
					path: `${PROJECT}/epics/:number/archive`,
					what: "Archives the epic.",
				},
				{
					method: "POST",
					path: `${PROJECT}/epics/:number/restore`,
					what: "Brings an archived epic back.",
				},
			],
		},
		{
			group: "What happens now",
			lines: [
				{
					method: "GET",
					path: `${PROJECT}/activity`,
					what: "What the Activity page shows: the live sessions with their runs, the sessions found dead, and the feed.",
				},
				{
					method: "GET",
					path: `${PROJECT}/timeline`,
					what: "The last 2, 5, 10 or 30 minutes of the live sessions, step by step.",
				},
				{
					method: "GET",
					path: `${PROJECT}/events`,
					what: "The event log itself, from a given time. Without one it is the whole log, which is large.",
				},
			],
		},
		{
			group: "Quality and retrospectives",
			lines: [
				{
					method: "GET",
					path: `${PROJECT}/totals`,
					what: "Cost, time and defects, by kind of work, model, effort and agent, and the faults caught in review.",
				},
				{
					method: "GET",
					path: `${PROJECT}/retrospectives`,
					what: "The project's retrospectives, and whether one is due.",
				},
				{
					method: "GET",
					path: `${PROJECT}/retrospectives/since-last`,
					what: "The work items finished and the defects that got a cause since the last retrospective.",
				},
				{
					method: "GET",
					path: `${PROJECT}/retrospectives/periods`,
					what: "The work finished before the first retrospective and after each one, with its cost, time and faults.",
				},
				{
					method: "GET",
					path: `${PROJECT}/retrospectives/:retrospective`,
					what: "One retrospective: what it read, the findings under each kind of fault, and its suggestions.",
				},
				{
					method: "POST",
					path: `${PROJECT}/retrospectives`,
					what: "Starts a retrospective, or takes over the one under way.",
				},
				{
					method: "POST",
					path: `${PROJECT}/retrospectives/kinds`,
					what: "Makes a kind of fault.",
				},
				{
					method: "POST",
					path: `${PROJECT}/retrospectives/sort`,
					what: "Sorts findings into kinds of fault.",
				},
				{
					method: "POST",
					path: `${PROJECT}/retrospectives/suggestions`,
					what: "Makes a suggestion.",
				},
				{
					method: "POST",
					path: `${PROJECT}/retrospectives/suggestions/:suggestion/state`,
					what: "Sets a suggestion's state: in effect, helped or withdrawn.",
				},
			],
		},
		{
			group: "Commits and worktrees",
			lines: [
				{
					method: "GET",
					path: `${PROJECT}/repository`,
					what: "Where the portal has each branch, and the commits that are not pushed.",
				},
				{
					method: "POST",
					path: `${PROJECT}/repository`,
					what: "Takes a state of the repository from its script, and records what is new in it.",
				},
				{
					method: "GET",
					path: `${PROJECT}/commits`,
					what: "Every commit of the project, newest first, with its state.",
				},
				{
					method: "POST",
					path: `${PROJECT}/clone`,
					what: "Makes the main folder of the project's clone known.",
				},
				{
					method: "GET",
					path: `${PROJECT}/worktrees`,
					what: "What the Worktrees page shows: each folder of the clone, its branch and its sessions.",
				},
				{
					method: "POST",
					path: `${PROJECT}/worktrees`,
					what: "Makes a worktree under a name, and runs the project's own steps in it.",
				},
				{
					method: "POST",
					path: `${PROJECT}/worktrees/:name/bring-up-to-date`,
					what: "Brings a worktree up to date with the main branch, and runs its steps.",
				},
				{
					method: "POST",
					path: `${PROJECT}/worktrees/:name/remove`,
					what: "Removes a worktree and its branch, when nothing there would be lost.",
				},
				{
					method: "POST",
					path: `${PROJECT}/worktrees/reports`,
					what: "Records what the worktree script did from the terminal.",
				},
			],
		},
		{
			group: "Telegram and questions",
			lines: [
				{
					method: "POST",
					path: `${PROJECT}/telegram`,
					what: "Turns Telegram on or off for the project.",
				},
				{
					method: "GET",
					path: `${PROJECT}/questions`,
					what: "Every question of the project, each with its state.",
				},
				{
					method: "POST",
					path: `${PROJECT}/questions`,
					what: "Records a question an agent asks the human, and sends it to Telegram while that is on.",
				},
				{
					method: "POST",
					path: `${PROJECT}/questions/:number/answer`,
					what: "Records the answer typed at the terminal.",
				},
				{
					method: "POST",
					path: `${PROJECT}/questions/:number/answer-on-page`,
					what: "Records the answer given with a click on the Activity page.",
				},
				{
					method: "POST",
					path: `${PROJECT}/questions/:number/wait`,
					what: "Holds the request until the question is answered or closed.",
				},
				{
					method: "GET",
					path: `${PROJECT}/messages`,
					what: "Every message an agent told the human, in the order of their numbers.",
				},
				{
					method: "POST",
					path: `${PROJECT}/messages`,
					what: "Records a message an agent tells the human, and sends it to Telegram while that is on.",
				},
			],
		},
		{
			group: "Help",
			lines: [
				{
					method: "GET",
					path: "/api/help",
					what: "The help pages in their order, each with its name and its title.",
				},
				{
					method: "GET",
					path: "/api/help/:page",
					what: "One help page, with its title and its text, and the list of the help pages.",
				},
			],
		},
	],
	others: [
		{
			method: "POST",
			path: "/mcp/:project",
			what: "The MCP tools of a project, for an agent.",
		},
		{
			method: "POST",
			path: "/v1/logs",
			what: "Takes in Claude Code's telemetry: the reports that become cost and time.",
		},
		{
			method: "GET",
			path: "/setup",
			what: "The setup guide, as text, for an agent that sets up another repository.",
		},
	],
};
