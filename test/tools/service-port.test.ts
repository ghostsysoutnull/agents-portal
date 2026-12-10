import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { afterEach, beforeEach, test } from "node:test";
import { type Extra, REGISTERED_PORT, ServiceScene } from "./service-scene.ts";

let scene: ServiceScene;
beforeEach(() => {
	scene = new ServiceScene();
});
afterEach(() => scene.remove());

function install(extra: Extra = {}) {
	return scene.run("portal-service.sh", ["install"], { extra });
}

const trialPort = { PORT: "4271" };

function unit(): string {
	return scene.read(scene.unitFile);
}

function askedAddresses(): string[] {
	return scene.calls().filter((call) => call.startsWith("curl "));
}

test("install with a PORT writes it into the real service", () => {
	install(trialPort);

	assert.match(unit(), /^Environment=PORT=4271$/m);
});

test("install with a PORT writes no data file into the real service, which keeps the real record", () => {
	install(trialPort);

	assert.doesNotMatch(unit(), /DATABASE_FILE/);
});

test("install with a PORT says the portal answers on that port", () => {
	const run = install(trialPort);

	assert.equal(run.code, 0);
	assert.equal(
		run.stdout,
		`OK: the portal answers on http://127.0.0.1:4271\nOK: the service is installed, in ${scene.unitFile}\n`,
	);
});

test("install with a PORT asks that port alone whether it is taken and whether the portal answers", () => {
	install(trialPort);

	assert.deepEqual(askedAddresses(), [
		"curl http://127.0.0.1:4271/",
		"curl http://127.0.0.1:4271/api/projects",
	]);
});

test("install with a PORT is refused when that port is taken, and changes nothing", () => {
	scene.takePort();

	const run = install(trialPort);

	assert.equal(run.code, 1);
	assert.equal(
		run.stderr,
		"FAILED: port 4271 is taken, most likely by a portal in a terminal; stop that one with Ctrl+C and run this again\n",
	);
	assert.ok(!existsSync(scene.serviceFolder));
	assert.ok(!existsSync(scene.unitFile));
});

test("install on a new port is refused when that port is taken, though the service runs on its old one", () => {
	install();
	const before = unit();
	scene.takePort();

	const run = install(trialPort);

	assert.match(run.stderr, /^FAILED: port 4271 is taken/);
	assert.equal(unit(), before);
});

test("install with a PORT moves a running service to that port", () => {
	install();

	const run = install(trialPort);

	assert.equal(run.code, 0);
	assert.match(
		run.stdout,
		/^OK: the portal answers on http:\/\/127.0.0.1:4271$/m,
	);
	assert.match(unit(), /^Environment=PORT=4271$/m);
});

test("install with no PORT and no service writes the service as it was before ports could be chosen", () => {
	install();

	assert.equal(
		unit(),
		`[Unit]
Description=Agents Portal
# Five failed starts within a minute stop the retries, so that a fault at
# start does not loop for ever.
StartLimitIntervalSec=60
StartLimitBurst=5

[Service]
WorkingDirectory=${scene.serviceFolder}

ExecStart=/usr/bin/env bash ${scene.serviceFolder}/tools/start-portal.sh
Restart=on-failure
RestartSec=2

[Install]
WantedBy=default.target
`,
	);
});

test("install with no PORT over a service with no PORT line writes it byte for byte", () => {
	install();
	const before = unit();

	install();

	assert.equal(unit(), before);
});

test("install with no PORT keeps the port the service has", () => {
	install(trialPort);

	const run = install();

	assert.match(unit(), /^Environment=PORT=4271$/m);
	assert.match(
		run.stdout,
		/^OK: the portal answers on http:\/\/127.0.0.1:4271$/m,
	);
});

test("install with PORT 4270 writes no PORT line, over a service that had another", () => {
	install(trialPort);

	const run = install({ PORT: "4270" });

	assert.doesNotMatch(unit(), /Environment=/);
	assert.match(
		run.stdout,
		/^OK: the portal answers on http:\/\/127.0.0.1:4270$/m,
	);
});

test("install takes the lowest port, 1", () => {
	install({ PORT: "1" });

	assert.match(unit(), /^Environment=PORT=1$/m);
});

test("install takes the highest port, 65535", () => {
	install({ PORT: "65535" });

	assert.match(unit(), /^Environment=PORT=65535$/m);
});

const notPorts: Readonly<Record<string, string>> = {
	zero: "0",
	"one past the highest": "65536",
	"a long number": "4271042710",
	"below zero": "-1",
	"a half": "4271.5",
	"a word": "trial",
	"one with a leading zero": "04271",
	"whitespace alone": " ",
	"one that ends in a line break": "4271\n",
};

for (const [kind, port] of Object.entries(notPorts)) {
	test(`install refuses a PORT that is ${kind}, before it asks or changes anything`, () => {
		const run = install({ PORT: port });

		assert.equal(run.code, 1);
		assert.equal(
			run.stderr,
			`FAILED: PORT is "${port}", not a whole number from 1 to 65535, so nothing changed; give a port such as PORT=4271\n`,
		);
		assert.deepEqual(scene.calls(), []);
		assert.ok(!existsSync(scene.serviceFolder));
		assert.ok(!existsSync(scene.unitFile));
	});
}

test("install refuses a PORT that is no port, and leaves the service as it was and running", () => {
	install(trialPort);
	const before = unit();
	scene.forgetCalls();

	install({ PORT: "65536" });

	assert.equal(unit(), before);
	assert.deepEqual(scene.calls(), []);
	assert.ok(scene.isActive());
});

test("install with an empty PORT counts as one with no PORT, and keeps the port the service has", () => {
	install(trialPort);

	install({ PORT: "" });

	assert.match(unit(), /^Environment=PORT=4271$/m);
});

test("install of the real service refuses a DATABASE_FILE, before it asks or changes anything", () => {
	const run = install({ PORT: "4271", DATABASE_FILE: "/tmp/trial.sqlite" });

	assert.equal(run.code, 1);
	assert.equal(
		run.stderr,
		"FAILED: DATABASE_FILE is set, but the real service keeps the real record, so nothing changed; a second portal needs PORTAL_SERVICE beside PORT and DATABASE_FILE\n",
	);
	assert.deepEqual(scene.calls(), []);
	assert.ok(!existsSync(scene.serviceFolder));
	assert.ok(!existsSync(scene.unitFile));
});

test("install of the real service with a DATABASE_FILE leaves the installed service as it was and running", () => {
	install();
	const before = unit();
	scene.forgetCalls();

	install({ PORT: "4271", DATABASE_FILE: "/tmp/trial.sqlite" });

	assert.equal(unit(), before);
	assert.deepEqual(scene.calls(), []);
	assert.ok(scene.isActive());
});

test("install of the real service counts an empty DATABASE_FILE as none", () => {
	const run = install({ DATABASE_FILE: "" });

	assert.equal(run.code, 0);
});

test("a second portal refuses a PORT that is no port", () => {
	const run = install({
		PORTAL_SERVICE: "agents-portal-trial",
		PORT: "0",
		DATABASE_FILE: "/tmp/trial.sqlite",
	});

	assert.match(run.stderr, /^FAILED: PORT is "0", not a whole number/);
});

test("update after install with a PORT keeps the port in the service, and asks it", () => {
	install(trialPort);
	const pushed = scene.commit("Tell the time", { "src/main.ts": "// Two.\n" });

	const run = scene.run("portal-service.sh", ["update"]);

	assert.equal(
		run.stdout,
		`The worktree script was not installed: .mcp.json names port ${REGISTERED_PORT}, and this service answers on 4271.\nOK: the service's folder holds ${pushed.slice(0, 7)} "Tell the time"; the portal was restarted and answers on http://127.0.0.1:4271\n`,
	);
	assert.match(unit(), /^Environment=PORT=4271$/m);
});

test("update with a PORT given keeps the port the service has: install alone sets it", () => {
	install(trialPort);
	scene.commit("Tell the time", { "src/main.ts": "// Two.\n" });

	const run = scene.run("portal-service.sh", ["update"], {
		extra: { PORT: "4272" },
	});

	assert.match(run.stdout, /answers on http:\/\/127.0.0.1:4271\n$/);
	assert.match(unit(), /^Environment=PORT=4271$/m);
});

test("restart asks the port the service has", () => {
	install(trialPort);
	scene.forgetCalls();

	const run = scene.run("portal-service.sh", ["restart"]);

	assert.equal(run.stdout, "OK: the portal answers on http://127.0.0.1:4271\n");
	assert.deepEqual(askedAddresses(), [
		"curl http://127.0.0.1:4271/api/projects",
	]);
});

test("start asks the port the service has", () => {
	install(trialPort);
	scene.run("portal-service.sh", ["stop"]);

	const run = scene.run("portal-service.sh", ["start"]);

	assert.equal(run.stdout, "OK: the portal answers on http://127.0.0.1:4271\n");
});

test("with no systemd, install with a PORT says to start the portal on that port", () => {
	scene.takeSystemdAway();

	const run = install(trialPort);

	assert.match(
		run.stdout,
		/so start the portal in a terminal with: PORT=4271 bash tools\/start-portal.sh\n$/,
	);
});

test("with no systemd, install with no PORT says to start the portal with none, after one that had a PORT", () => {
	scene.takeSystemdAway();
	install(trialPort);

	const run = install();

	assert.match(
		run.stdout,
		/so start the portal in a terminal with: bash tools\/start-portal.sh\n$/,
	);
});

test("the usage says that PORT sets the real service's port too", () => {
	const run = scene.run("portal-service.sh", []);

	assert.match(
		run.stdout,
		/^- PORT given to install sets the port of the real service too/m,
	);
});

test("the usage runs from its first line to its last", () => {
	const run = scene.run("portal-service.sh", []);

	assert.match(
		run.stdout,
		/^Runs the portal as a service of this user, so that it needs no terminal\.\n/,
	);
	assert.match(
		run.stdout,
		/service's folder and the record alone; the portal runs in a terminal\.\n$/,
	);
});
