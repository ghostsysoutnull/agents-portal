import assert from "node:assert/strict";
import { test } from "node:test";
import { QuestionPortal } from "./question-portal.ts";

test("the list of questions has sessionName beside the session of a session with a name, and none beside one without", async (context) => {
	const scene = await QuestionPortal.start(context);
	await scene.portal.post("/projects/AP/items/AP-1/claim", {
		session: 1,
		sessionName: "telegram formatting",
	});
	await scene.ask({ session: 1, text: "Which?" });
	await scene.ask({ session: 2, text: "And then?" });

	const { body } = await scene.portal.get("/projects/AP/questions");

	const [named, unnamed] = body.questions;
	assert.equal(named.session, 1);
	assert.equal(named.sessionName, "telegram formatting");
	assert.equal(unnamed.session, 2);
	assert.equal("sessionName" in unnamed, false);
});
