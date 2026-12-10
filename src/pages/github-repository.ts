// The one place a page may leave the portal for, but the public site that the
// row of links leads to under "About": a repository on GitHub, as
// the repository's address checks it. Its owner and its repository are each a
// name GitHub can have, and nothing follows them.
const GITHUB_REPOSITORY =
	/^https:\/\/github\.com\/([A-Za-z0-9._-]+)\/([A-Za-z0-9._-]+)$/;

const NAMES_GITHUB_HAS_NOT = [".", ".."];

export function isGitHubRepository(web: string): boolean {
	const names = GITHUB_REPOSITORY.exec(web)?.slice(1) ?? [];
	return (
		names.length > 0 &&
		names.every((name) => !NAMES_GITHUB_HAS_NOT.includes(name))
	);
}
