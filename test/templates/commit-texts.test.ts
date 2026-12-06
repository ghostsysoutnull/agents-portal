import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { test } from "node:test";
import type { Repositories } from "./repositories.ts";
import { commitOf, installedScene } from "./scene.ts";

const ADA = "Ada <ada@example.com> 1764940000 +0000";

// Writes a commit object as it is given, after HEAD, which git's own commit
// would not: it refuses an empty name, and makes a message UTF-8. Moves main
// to it, and gives its id.
async function writeCommit(
	repositories: Repositories,
	clone: string,
	{ author, message }: { author: string; message: Buffer },
): Promise<string> {
	const parent = await repositories.git(clone, "rev-parse", "HEAD");
	const tree = await repositories.git(clone, "rev-parse", "HEAD^{tree}");
	const head = `tree ${tree}\nparent ${parent}\nauthor ${author}\ncommitter ${ADA}\n\n`;
	const objectFile = repositories.path("commit-object");
	writeFileSync(objectFile, Buffer.concat([Buffer.from(head), message]));
	const id = await repositories.git(
		clone,
		"hash-object",
		"-w",
		"-t",
		"commit",
		objectFile,
	);
	await repositories.git(clone, "update-ref", "refs/heads/main", id);
	return id;
}

test("a commit by an author with an empty name reaches the portal as (no name)", async (t) => {
	const { portal, repositories, clone } = await installedScene(t);
	await repositories.commit(clone, "AP-1: a change");

	const nameless = await writeCommit(repositories, clone, {
		author: " <nobody@example.com> 1764940000 +0000",
		message: Buffer.from("AP-1: by nobody\n"),
	});
	await repositories.send(clone);

	assert.equal((await commitOf(portal, nameless)).author, "(no name)");
});

test("a commit whose message is not UTF-8 reaches the portal, with the mark for what is not", async (t) => {
	const { portal, repositories, clone } = await installedScene(t);
	await repositories.commit(clone, "AP-1: a change");

	const latin = await writeCommit(repositories, clone, {
		author: ADA,
		message: Buffer.from("AP-1: caf\xe9\n", "latin1"),
	});
	await repositories.send(clone);

	assert.equal((await commitOf(portal, latin)).message, "AP-1: caf�");
});

test("a commit's time is the committer's, not the author's", async (t) => {
	const { portal, repositories, clone } = await installedScene(t);

	await repositories.run(
		clone,
		["git", "commit", "-q", "--allow-empty", "-m", "AP-1: two times"],
		{
			GIT_AUTHOR_DATE: "2020-01-01T00:00:00Z",
			GIT_COMMITTER_DATE: "2026-12-01T10:00:00+01:00",
		},
	);
	const commit = await repositories.git(clone, "rev-parse", "HEAD");
	await repositories.send(clone);

	assert.equal((await commitOf(portal, commit)).at, "2026-12-01T09:00:00Z");
});
