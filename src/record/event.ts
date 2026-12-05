export type Actor =
	| { readonly kind: "session"; readonly session: number }
	| { readonly kind: "api" };

export type WorkItemKind = "feature" | "defect" | "task";

export type EventBody =
	| {
			readonly kind: "project-created";
			readonly details: { readonly name: string };
	  }
	| {
			readonly kind: "session-started";
			readonly details: {
				readonly agent: string;
				readonly claudeCodeSessionId?: string;
			};
	  }
	| {
			readonly kind: "session-seen";
			readonly details: Record<string, never>;
	  }
	| {
			readonly kind: "item-created";
			readonly details: {
				readonly item: string;
				readonly kind: WorkItemKind;
				readonly title: string;
				readonly description: string;
			};
	  }
	| {
			readonly kind: "item-claimed";
			readonly details: { readonly item: string };
	  }
	| {
			readonly kind: "item-finished";
			readonly details: { readonly item: string };
	  }
	| {
			readonly kind: "cause-recorded";
			readonly details: { readonly item: string; readonly cause: string };
	  }
	| {
			readonly kind: "note-added";
			readonly details: { readonly item: string; readonly text: string };
	  }
	| {
			readonly kind: "handoff-recorded";
			readonly details: {
				readonly done: string;
				readonly left: string;
				readonly learned: string;
			};
	  };

export type NewEvent = EventBody & {
	readonly project: string;
	readonly actor: Actor;
};

export type RecordedEvent = NewEvent & {
	readonly sequence: number;
	readonly at: Temporal.Instant;
};
