import assert from "node:assert/strict";
import { test } from "node:test";
import { AddressCode } from "../../src/pages/address-code.ts";
import type { TakenPartAnswer } from "../../src/pages/addresses-answer.ts";
import { RequestSample } from "../../src/pages/request-sample.ts";
import { takesTipOf } from "../../src/pages/takes-tip.ts";

function partWith(
	sample: unknown,
	needed: readonly boolean[],
): TakenPartAnswer {
	return {
		fields: needed.map((isNeeded, index) => ({
			name: `field${index}`,
			fits: "text",
			needed: isNeeded,
		})),
		rules: [],
		sample,
	};
}

// What the button Copy as curl holds, as the browser reads it.
function curlOf(sample: RequestSample): Record<string, string> {
	const button = /<button[^>]*>Copy as curl<\/button>/.exec(
		sample.render().toString(),
	)?.[0];
	assert.ok(button);
	return Object.fromEntries(
		[...button.matchAll(/ (data-copy-[a-z]+)="([^"]*)"/g)].map(
			([, name, value]) => [
				name,
				(value ?? "")
					.replaceAll("&#39;", "'")
					.replaceAll("&quot;", '"')
					.replaceAll("&amp;", "&"),
			],
		),
	);
}

test("a query and a body are joined with and in the tip", () => {
	const tip = takesTipOf({
		query: partWith({}, [false]),
		body: partWith({}, [true, false]),
	});

	assert.equal(
		tip,
		"Takes 1 query, none needed and a body of 2 fields, 1 needed",
	);
});

test("a count of a thousand or more has its thousands separated in the tip", () => {
	const tip = takesTipOf({ body: partWith({}, Array(1200).fill(true)) });

	assert.equal(tip, "Takes a body of 1,200 fields, 1,200 needed");
});

test("a ' inside a body is written '\\'' in the curl command, so that the command stays whole", () => {
	const sample = new RequestSample(
		{ method: "POST", address: "/api/projects/{project}/messages" },
		{ body: partWith({ text: "it's" }, [true]) },
		new AddressCode("AP"),
	);

	assert.equal(
		curlOf(sample)["data-copy-end"],
		`' \\\n  -H 'Content-Type: application/json' \\\n  -d '{\n  "text": "it'\\''s"\n}'`,
	);
});

test("a ' inside an address is written %27 in the curl command", () => {
	const sample = new RequestSample(
		{ method: "GET", address: "/api/projects/{project}/search" },
		{ query: partWith({ text: "it's" }, [true]) },
		new AddressCode("AP"),
	);

	assert.deepEqual(curlOf(sample), {
		"data-copy-start": "curl '",
		"data-copy-address": "/api/projects/AP/search?text=it%27s",
		"data-copy-end": "'",
	});
});

test("a read with a part left to fill has -g, and its sample is no link", () => {
	const sample = new RequestSample(
		{ method: "GET", address: "/api/projects/{project}/items/{item}" },
		{ query: partWith({ field0: "text" }, [false]) },
		new AddressCode("AP"),
	);

	assert.equal(curlOf(sample)["data-copy-start"], "curl -g '");
	assert.doesNotMatch(sample.render().toString(), /<a /);
});

test("an address of a query and a body has the query after it and the body on the next lines", () => {
	const sample = new RequestSample(
		{ method: "POST", address: "/api/things" },
		{
			query: partWith({ minutes: "2" }, [false]),
			body: partWith({ text: "text" }, [true]),
		},
		new AddressCode(undefined),
	);

	assert.match(
		sample.render().toString(),
		/<pre class="request">POST \/api\/things\?minutes=2\n\{\n {2}&quot;text&quot;: &quot;text&quot;\n\}<\/pre>/,
	);
});
