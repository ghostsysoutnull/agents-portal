import assert from "node:assert/strict";
import { test } from "node:test";
import { UnknownProjectError } from "../../src/record/unknown-project-error.ts";
import {
	api,
	type CommitRecord,
	recordWithTwoProjects,
} from "./commit-record.ts";

const ENGINE = "https://github.com/ada/engine";
const FORK = "https://github.com/grace/engine";
const MIRROR = "https://github.com/alan/engine";

type Remote = { readonly name: string; readonly web: string };

// Takes a state of the project's repository with no commit and no branch, and
// the remotes given.
function takeRemotes(
	record: CommitRecord,
	remotes: readonly Remote[],
	project = "AP",
): void {
	record.commits.takeState(
		{ project, commits: [], branches: [], remotes },
		api,
	);
}

test("a project with no remote has no repository web", () => {
	const record = recordWithTwoProjects();

	assert.equal(record.commits.findRepositoryWeb("AP"), undefined);
});

test("the repository web is origin's, though another remote comes first by name", () => {
	const record = recordWithTwoProjects();

	takeRemotes(record, [
		{ name: "fork", web: FORK },
		{ name: "origin", web: ENGINE },
	]);

	assert.equal(record.commits.findRepositoryWeb("AP"), ENGINE);
});

test("with no origin, the repository web is that of the first remote by name, compared as plain text", () => {
	const record = recordWithTwoProjects();

	takeRemotes(record, [
		{ name: "upstream", web: FORK },
		{ name: "Mirror", web: MIRROR },
	]);

	assert.equal(record.commits.findRepositoryWeb("AP"), MIRROR);
});

test("the repository web is origin's newest address", () => {
	const record = recordWithTwoProjects();
	takeRemotes(record, [{ name: "origin", web: ENGINE }]);

	takeRemotes(record, [{ name: "origin", web: FORK }]);

	assert.equal(record.commits.findRepositoryWeb("AP"), FORK);
});

test("once origin is gone, the repository web is the first remote's left", () => {
	const record = recordWithTwoProjects();
	takeRemotes(record, [
		{ name: "origin", web: ENGINE },
		{ name: "upstream", web: FORK },
	]);

	takeRemotes(record, [{ name: "upstream", web: FORK }]);

	assert.equal(record.commits.findRepositoryWeb("AP"), FORK);
});

test("once every remote is gone, the project has no repository web", () => {
	const record = recordWithTwoProjects();
	takeRemotes(record, [{ name: "origin", web: ENGINE }]);

	takeRemotes(record, []);

	assert.equal(record.commits.findRepositoryWeb("AP"), undefined);
});

test("another project's remote is not the project's repository web", () => {
	const record = recordWithTwoProjects();

	takeRemotes(record, [{ name: "origin", web: ENGINE }], "XY");

	assert.equal(record.commits.findRepositoryWeb("AP"), undefined);
	assert.equal(record.commits.findRepositoryWeb("XY"), ENGINE);
});

test("the repository web of a project that does not exist is refused", () => {
	const record = recordWithTwoProjects();

	assert.throws(
		() => record.commits.findRepositoryWeb("ZZ"),
		UnknownProjectError,
	);
});
