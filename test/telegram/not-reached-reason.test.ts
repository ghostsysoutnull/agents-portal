import assert from "node:assert/strict";
import { test } from "node:test";
import {
	type CallMoment,
	reasonOf,
} from "../../src/telegram/not-reached-reason.ts";
import { KEY } from "./telegram-scene.ts";

const TEN_SECONDS = Temporal.Duration.from({ seconds: 10 });

const BEFORE_AN_ANSWER: CallMoment = { limit: TEN_SECONDS };

const WHILE_READING: CallMoment = { limit: TEN_SECONDS, status: 200 };

const TIMED_OUT = new DOMException("The operation timed out.", "TimeoutError");

// A fault such as fetch throws, with the code on its cause.
function faultWithCause(cause: object): Error {
	return new TypeError("fetch failed", { cause });
}

const FORTY_CHARACTERS = "E".repeat(40);

test("a fault whose message holds the key and /bot: no reason holds either", () => {
	const address = `http://127.0.0.1:1/bot${KEY}/getMe`;
	const faults = [
		new TypeError(`fetch failed for ${address}`, {
			cause: { code: "ECONNREFUSED", message: address },
		}),
		new DOMException(`${address} timed out`, "TimeoutError"),
	];
	const moments = [BEFORE_AN_ANSWER, WHILE_READING];

	const reasons = faults.flatMap((fault) =>
		moments.map((moment) => reasonOf(fault, moment)),
	);

	assert.deepEqual(reasons, [
		"the connection failed (ECONNREFUSED)",
		"the answer could not be read (HTTP 200)",
		"no answer within 10 s",
		"no answer within 10 s",
	]);
	assert.ok(reasons.every((reason) => !reason.includes(KEY)));
	assert.ok(reasons.every((reason) => !reason.includes("/bot")));
});

const LIMITS: ReadonlyArray<readonly [Temporal.Duration, string]> = [
	[TEN_SECONDS, "no answer within 10 s"],
	[Temporal.Duration.from({ milliseconds: 50 }), "no answer within 0.05 s"],
	[
		Temporal.Duration.from({ seconds: 1, milliseconds: 50 }),
		"no answer within 1.05 s",
	],
];

for (const [limit, expected] of LIMITS) {
	test(`a passed limit reads: ${expected}`, () => {
		assert.equal(reasonOf(TIMED_OUT, { limit }), expected);
	});
}

test("a passed limit while the answer is read is no answer in time", () => {
	assert.equal(reasonOf(TIMED_OUT, WHILE_READING), "no answer within 10 s");
});

const PLACES_OF_A_CODE: ReadonlyArray<readonly [string, unknown]> = [
	["the fault itself", Object.assign(new Error("failed"), { code: "EPIPE" })],
	["its cause", faultWithCause({ code: "EPIPE" })],
	[
		"the first of its cause's errors",
		faultWithCause({ errors: [{ code: "EPIPE" }] }),
	],
	[
		"the second of its cause's errors",
		faultWithCause({ errors: [{}, { code: "EPIPE" }] }),
	],
];

for (const [place, fault] of PLACES_OF_A_CODE) {
	test(`a code on ${place} is found`, () => {
		assert.equal(
			reasonOf(fault, BEFORE_AN_ANSWER),
			"the connection failed (EPIPE)",
		);
	});
}

test("the codes are looked for on the fault, its cause, then its cause's errors in order", () => {
	const orders: ReadonlyArray<readonly [unknown, string]> = [
		[
			Object.assign(faultWithCause({ code: "ECAUSE" }), { code: "EFAULT" }),
			"EFAULT",
		],
		[
			faultWithCause({ code: "ECAUSE", errors: [{ code: "EFIRST" }] }),
			"ECAUSE",
		],
		[
			faultWithCause({ errors: [{ code: "EFIRST" }, { code: "ESECOND" }] }),
			"EFIRST",
		],
	];

	const reasons = orders.map(([fault]) => reasonOf(fault, BEFORE_AN_ANSWER));

	assert.deepEqual(
		reasons,
		orders.map(([, code]) => `the connection failed (${code})`),
	);
});

test("a code that does not pass is passed over for a later one that does", () => {
	const fault = Object.assign(faultWithCause({ code: "ECONNRESET" }), {
		code: "econnrefused",
	});

	assert.equal(
		reasonOf(fault, BEFORE_AN_ANSWER),
		"the connection failed (ECONNRESET)",
	);
});

test("a code of 40 characters is written", () => {
	const fault = faultWithCause({ code: FORTY_CHARACTERS });

	assert.equal(
		reasonOf(fault, BEFORE_AN_ANSWER),
		`the connection failed (${FORTY_CHARACTERS})`,
	);
});

const CODES_THAT_DO_NOT_PASS: ReadonlyArray<readonly [string, unknown]> = [
	["with a small letter", "ECONNrefused"],
	["with a colon", "123456:ABC_DEF"],
	["of 41 characters", `${FORTY_CHARACTERS}E`],
	["that is the number 23", 23],
	["that is empty", ""],
];

for (const [name, code] of CODES_THAT_DO_NOT_PASS) {
	test(`a code ${name}: no brackets`, () => {
		const fault = Object.assign(faultWithCause({ code }), { code });

		assert.equal(reasonOf(fault, BEFORE_AN_ANSWER), "the connection failed");
	});
}

const FAULTS_NOT_OBJECTS: ReadonlyArray<readonly [string, unknown]> = [
	["a text", `fetch failed for /bot${KEY}/getMe`],
	["undefined", undefined],
	["null", null],
	["a number", 23],
];

for (const [name, fault] of FAULTS_NOT_OBJECTS) {
	test(`a fault that is ${name}: the connection failed`, () => {
		assert.equal(reasonOf(fault, BEFORE_AN_ANSWER), "the connection failed");
	});
}

test("a fault whose parts throw when they are read gives a fixed reason, and throws nothing", () => {
	const address = `http://127.0.0.1:1/bot${KEY}/getMe`;
	const throwing = (): never => {
		throw new Error(address);
	};
	const faults: readonly object[] = [
		{
			get name() {
				return throwing();
			},
		},
		{
			get cause() {
				return throwing();
			},
		},
		{
			get code() {
				return throwing();
			},
		},
		{ cause: { errors: new Proxy([], { get: throwing }) } },
		{
			cause: {
				errors: [
					{
						get code() {
							return throwing();
						},
					},
				],
			},
		},
	];

	for (const fault of faults) {
		assert.equal(reasonOf(fault, BEFORE_AN_ANSWER), "the connection failed");
	}
});
