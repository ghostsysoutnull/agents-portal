export function projectKeyOf(workItemId: string): string {
	return workItemId.slice(0, workItemId.lastIndexOf("-"));
}
