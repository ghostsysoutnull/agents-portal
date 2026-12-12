import type { Context, ErrorHandler, Handler, NotFoundHandler } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { CauseNotAnotherWorkItemError } from "../record/cause-not-another-work-item-error.ts";
import { CauseNotStatedError } from "../record/cause-not-stated-error.ts";
import { CauseOfNotADefectError } from "../record/cause-of-not-a-defect-error.ts";
import { CommitMissingError } from "../record/commit-missing-error.ts";
import { DefectNotDoneError } from "../record/defect-not-done-error.ts";
import { DoneWorkItemNotArchivedError } from "../record/done-work-item-not-archived-error.ts";
import { FindingAlreadyRejectedError } from "../record/finding-already-rejected-error.ts";
import { FindingDoesNotFitError } from "../record/finding-does-not-fit-error.ts";
import { FindingForLaterNotSortedError } from "../record/finding-for-later-not-sorted-error.ts";
import { FindingListedTwiceError } from "../record/finding-listed-twice-error.ts";
import { FindingWithdrawnError } from "../record/finding-withdrawn-error.ts";
import { GroupArchivedError } from "../record/group-archived-error.ts";
import { GroupHoldsWorkNotDoneError } from "../record/group-holds-work-not-done-error.ts";
import { HeldWorkItemNotArchivedError } from "../record/held-work-item-not-archived-error.ts";
import { InvalidCauseError } from "../record/invalid-cause-error.ts";
import { KindDoesNotFitError } from "../record/kind-does-not-fit-error.ts";
import { KindNameTakenError } from "../record/kind-name-taken-error.ts";
import { MessageDoesNotFitError } from "../record/message-does-not-fit-error.ts";
import { NoClaimToReleaseError } from "../record/no-claim-to-release-error.ts";
import { NoRetrospectiveUnderWayError } from "../record/no-retrospective-under-way-error.ts";
import { NotADefectError } from "../record/not-a-defect-error.ts";
import { OpenWorkOrderDoesNotFitError } from "../record/open-work-order-does-not-fit-error.ts";
import { ProjectKeyTakenError } from "../record/project-key-taken-error.ts";
import type { Projects } from "../record/projects.ts";
import { QuestionDoesNotFitError } from "../record/question-does-not-fit-error.ts";
import { QuestionOfAnotherSessionError } from "../record/question-of-another-session-error.ts";
import { RetrospectiveNotHeldError } from "../record/retrospective-not-held-error.ts";
import { SectionTooLongError } from "../record/section-too-long-error.ts";
import { SessionEndedError } from "../record/session-ended-error.ts";
import { SessionNameDoesNotFitError } from "../record/session-name-does-not-fit-error.ts";
import { SliceOrderDoesNotFitError } from "../record/slice-order-does-not-fit-error.ts";
import { SuggestionDoesNotFitError } from "../record/suggestion-does-not-fit-error.ts";
import { SuggestionJudgedTooSoonError } from "../record/suggestion-judged-too-soon-error.ts";
import { SuggestionMoveNotAllowedError } from "../record/suggestion-move-not-allowed-error.ts";
import { SuggestionsUsedUpError } from "../record/suggestions-used-up-error.ts";
import { UnknownFindingError } from "../record/unknown-finding-error.ts";
import { UnknownGroupError } from "../record/unknown-group-error.ts";
import { UnknownIsNoCauseError } from "../record/unknown-is-no-cause-error.ts";
import { UnknownKindError } from "../record/unknown-kind-error.ts";
import { UnknownProjectError } from "../record/unknown-project-error.ts";
import { UnknownQuestionError } from "../record/unknown-question-error.ts";
import { UnknownRetrospectiveError } from "../record/unknown-retrospective-error.ts";
import { UnknownSessionError } from "../record/unknown-session-error.ts";
import { UnknownSuggestionError } from "../record/unknown-suggestion-error.ts";
import { UnknownWorkItemError } from "../record/unknown-work-item-error.ts";
import { WorkItemArchivedError } from "../record/work-item-archived-error.ts";
import { WorkItemDoneError } from "../record/work-item-done-error.ts";
import { WorkItemHeldError } from "../record/work-item-held-error.ts";
import { WorkItemInArchivedGroupError } from "../record/work-item-in-archived-group-error.ts";
import { WorkItemNeverClaimedError } from "../record/work-item-never-claimed-error.ts";
import { WorkItemNotHeldError } from "../record/work-item-not-held-error.ts";
import { TelegramNotConnectedError } from "../telegram/telegram-not-connected-error.ts";
import { NoSuchWorktreeError } from "../worktrees/no-such-worktree-error.ts";
import { PortalStoppingError } from "../worktrees/portal-stopping-error.ts";
import { WorktreeChangeStoppedError } from "../worktrees/worktree-change-stopped-error.ts";
import { WorktreeScriptFailedError } from "../worktrees/worktree-script-failed-error.ts";
import { WorktreeScriptRefusedError } from "../worktrees/worktree-script-refused-error.ts";
import { WorktreesNotReadInTimeError } from "../worktrees/worktrees-not-read-in-time-error.ts";
import { withCameBack } from "./came-back.ts";
import { CloneGoneError } from "./clone-gone-error.ts";
import { CloneNotReadError } from "./clone-not-read-error.ts";
import { FolderNotThereError } from "./folder-not-there-error.ts";
import { HostNotAllowedError } from "./host-not-allowed-error.ts";
import { InvalidInputError } from "./invalid-input-error.ts";
import { NoCloneKnownError } from "./no-clone-known-error.ts";
import { NotJsonError } from "./not-json-error.ts";
import { NotMainFolderError } from "./not-main-folder-error.ts";
import type { PortalEnv } from "./portal-env.ts";
import { SessionAtWorkError } from "./session-at-work-error.ts";

const INPUT_DOES_NOT_FIT = 400;
const HOST_NOT_ALLOWED = 403;
const DOES_NOT_EXIST = 404;
const METHOD_NOT_ALLOWED = 405;
const RULE_REFUSES = 409;
const NOT_JSON = 415;

type ErrorClass = abstract new (...args: never[]) => Error;

const STATUS_OF_REFUSAL: ReadonlyArray<
	readonly [ErrorClass, ContentfulStatusCode]
> = [
	[InvalidInputError, INPUT_DOES_NOT_FIT],
	[SectionTooLongError, INPUT_DOES_NOT_FIT],
	[CauseNotStatedError, INPUT_DOES_NOT_FIT],
	[NotADefectError, INPUT_DOES_NOT_FIT],
	[InvalidCauseError, INPUT_DOES_NOT_FIT],
	[CauseOfNotADefectError, INPUT_DOES_NOT_FIT],
	[UnknownIsNoCauseError, INPUT_DOES_NOT_FIT],
	[CauseNotAnotherWorkItemError, INPUT_DOES_NOT_FIT],
	[FindingDoesNotFitError, INPUT_DOES_NOT_FIT],
	[SliceOrderDoesNotFitError, INPUT_DOES_NOT_FIT],
	[OpenWorkOrderDoesNotFitError, INPUT_DOES_NOT_FIT],
	[QuestionDoesNotFitError, INPUT_DOES_NOT_FIT],
	[MessageDoesNotFitError, INPUT_DOES_NOT_FIT],
	[KindDoesNotFitError, INPUT_DOES_NOT_FIT],
	[FindingListedTwiceError, INPUT_DOES_NOT_FIT],
	[SuggestionDoesNotFitError, INPUT_DOES_NOT_FIT],
	[SessionNameDoesNotFitError, INPUT_DOES_NOT_FIT],
	[HostNotAllowedError, HOST_NOT_ALLOWED],
	[UnknownProjectError, DOES_NOT_EXIST],
	[UnknownWorkItemError, DOES_NOT_EXIST],
	[UnknownSessionError, DOES_NOT_EXIST],
	[UnknownFindingError, DOES_NOT_EXIST],
	[UnknownGroupError, DOES_NOT_EXIST],
	[UnknownQuestionError, DOES_NOT_EXIST],
	[UnknownKindError, DOES_NOT_EXIST],
	[UnknownSuggestionError, DOES_NOT_EXIST],
	[UnknownRetrospectiveError, DOES_NOT_EXIST],
	[NoSuchWorktreeError, DOES_NOT_EXIST],
	[WorkItemHeldError, RULE_REFUSES],
	[WorkItemDoneError, RULE_REFUSES],
	[WorkItemNotHeldError, RULE_REFUSES],
	[NoClaimToReleaseError, RULE_REFUSES],
	[DefectNotDoneError, RULE_REFUSES],
	[WorkItemNeverClaimedError, RULE_REFUSES],
	[WorkItemArchivedError, RULE_REFUSES],
	[HeldWorkItemNotArchivedError, RULE_REFUSES],
	[DoneWorkItemNotArchivedError, RULE_REFUSES],
	[GroupHoldsWorkNotDoneError, RULE_REFUSES],
	[GroupArchivedError, RULE_REFUSES],
	[WorkItemInArchivedGroupError, RULE_REFUSES],
	[SessionEndedError, RULE_REFUSES],
	[FindingAlreadyRejectedError, RULE_REFUSES],
	[FindingWithdrawnError, RULE_REFUSES],
	[ProjectKeyTakenError, RULE_REFUSES],
	[CommitMissingError, RULE_REFUSES],
	[TelegramNotConnectedError, RULE_REFUSES],
	[QuestionOfAnotherSessionError, RULE_REFUSES],
	[NoRetrospectiveUnderWayError, RULE_REFUSES],
	[RetrospectiveNotHeldError, RULE_REFUSES],
	[KindNameTakenError, RULE_REFUSES],
	[FindingForLaterNotSortedError, RULE_REFUSES],
	[SuggestionsUsedUpError, RULE_REFUSES],
	[SuggestionJudgedTooSoonError, RULE_REFUSES],
	[SuggestionMoveNotAllowedError, RULE_REFUSES],
	[FolderNotThereError, RULE_REFUSES],
	[NotMainFolderError, RULE_REFUSES],
	[WorktreeScriptRefusedError, RULE_REFUSES],
	[WorktreeScriptFailedError, RULE_REFUSES],
	[WorktreesNotReadInTimeError, RULE_REFUSES],
	[WorktreeChangeStoppedError, RULE_REFUSES],
	[PortalStoppingError, RULE_REFUSES],
	[NoCloneKnownError, RULE_REFUSES],
	[CloneGoneError, RULE_REFUSES],
	[CloneNotReadError, RULE_REFUSES],
	[SessionAtWorkError, RULE_REFUSES],
	[NotJsonError, NOT_JSON],
];

// Turns a refusal of the record or of the door into its one-line answer. Any
// other error is a fault of the portal, and is left to the server.
export function answerRefusal(projects: Projects): ErrorHandler<PortalEnv> {
	return (error, context) => {
		const status = findStatusOfRefusal(error);
		if (status === undefined) {
			throw error;
		}
		const body = {
			refusal: error.message,
			...projectsIfUnknown(error, projects),
		};
		return context.json(withCameBack(context, body), status);
	};
}

// A caller that named a project that does not exist is shown those that do.
function projectsIfUnknown(error: Error, projects: Projects): object {
	return error instanceof UnknownProjectError
		? { projects: projects.getAll() }
		: {};
}

export const answerNoAddress: NotFoundHandler = (context: Context) =>
	context.json({ refusal: noAddressRefusal(context) }, DOES_NOT_EXIST);

// The page that says an address is not there, with the line of refusal.
export type NoAddressPage = {
	serveNoAddress(refusal: string): Response;
};

// The first parts of a path under which every answer is JSON: the REST API,
// the MCP tools and the telemetry intake.
const FIRST_PARTS_OF_JSON = new Set(["api", "mcp", "v1"]);

// A browser that asks for a page that is not there gets a page with a way
// back; any other caller gets the refusal as JSON.
export function answerNoAddressOrPage(page: NoAddressPage): NotFoundHandler {
	return (context: Context) =>
		isPageAskedFor(context)
			? page.serveNoAddress(noAddressRefusal(context))
			: answerNoAddress(context);
}

// HEAD is not GET here: Hono routes a HEAD as a GET, but the request keeps
// its own method.
function isPageAskedFor(context: Context): boolean {
	const accept = context.req.header("accept") ?? "";
	const firstPart = context.req.path.split("/")[1] ?? "";
	return (
		context.req.method === "GET" &&
		accept.toLowerCase().includes("text/html") &&
		!FIRST_PARTS_OF_JSON.has(firstPart)
	);
}

// Hono gives the path decoded, so the line has it as the caller meant it.
export function noAddressRefusal(context: Context): string {
	return `There is no address ${context.req.method} ${context.req.path}: check the method and the path.`;
}

// The MCP tools keep no session between calls, so there is no stream to open
// with GET and no session to end with DELETE.
export const answerMcpMethodNotAllowed: Handler = (context: Context) => {
	context.header("Allow", "POST");
	return context.json(
		{
			refusal: `The MCP tools answer only POST, not ${context.req.method}: send each call as a POST.`,
		},
		METHOD_NOT_ALLOWED,
	);
};

function findStatusOfRefusal(error: Error): ContentfulStatusCode | undefined {
	return STATUS_OF_REFUSAL.find(
		([errorClass]) => error instanceof errorClass,
	)?.[1];
}
