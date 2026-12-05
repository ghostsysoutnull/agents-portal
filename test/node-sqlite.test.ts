import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";

test("Node's built-in SQLite reads back a row written to a database in memory", () => {
	const database = new DatabaseSync(":memory:");
	database.exec("CREATE TABLE note (text TEXT NOT NULL)");
	database.prepare("INSERT INTO note (text) VALUES (?)").run("hello");

	const row = database.prepare("SELECT text FROM note").get();

	assert.deepEqual({ ...row }, { text: "hello" });
	database.close();
});
