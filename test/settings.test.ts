import assert from "node:assert/strict";
import {
	linkSync,
	mkdirSync,
	mkdtempSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { readSettings, type Whereabouts } from "../src/settings.ts";

// A home folder of its own, whose service-folder file names the service's
// folder as tools/portal-service.sh install writes it.
const home = mkdtempSync(join(tmpdir(), "settings-"));
after(() => rmSync(home, { recursive: true, force: true }));
const recordFolder = join(home, ".local/share/agents-portal");
const realRecord = join(recordFolder, "portal.sqlite");
const serviceFolderFile = join(recordFolder, "service-folder");
const serviceFolder = join(home, "code/agents-portal-service");
mkdirSync(recordFolder, { recursive: true });
mkdirSync(serviceFolder, { recursive: true });
writeFileSync(serviceFolderFile, `${serviceFolder}\n`);

const otherDataFile = "/tmp/check/portal.sqlite";

const inServiceFolder: Whereabouts = {
	codeFolder: serviceFolder,
	homeFolder: home,
};
const inMainFolder: Whereabouts = {
	codeFolder: join(home, "code/agents-portal"),
	homeFolder: home,
};

const REAL_RECORD_OUTSIDE_SERVICE_FOLDER =
	"DATABASE_FILE names the real record, which only the code of the service's folder opens; leave DATABASE_FILE unset for the real portal, or name a file of your own";

// A home folder whose service-folder file is as a test makes it, or missing.
function homeWithFile(makeFile: (file: string) => void): Whereabouts {
	const otherHome = mkdtempSync(join(tmpdir(), "settings-"));
	after(() => rmSync(otherHome, { recursive: true, force: true }));
	mkdirSync(join(otherHome, ".local/share/agents-portal"), { recursive: true });
	makeFile(join(otherHome, ".local/share/agents-portal/service-folder"));
	return { codeFolder: serviceFolder, homeFolder: otherHome };
}

function realRecordOf({ homeFolder }: Whereabouts): string {
	return join(homeFolder, ".local/share/agents-portal/portal.sqlite");
}

test("with no DATABASE_FILE, the settings are refused with one line that names it", () => {
	const read = () => readSettings({}, inServiceFolder);

	assert.throws(read, {
		message:
			"DATABASE_FILE takes the path of a file; the scripts in tools/ name the real record when it is not set",
	});
});

test("with only DATABASE_FILE set, the port is 4270", () => {
	const settings = readSettings({ DATABASE_FILE: otherDataFile });

	assert.equal(settings.port, 4270);
});

test("with only DATABASE_FILE set, the silence limit is 30 minutes", () => {
	const settings = readSettings({ DATABASE_FILE: otherDataFile });

	assert.equal(settings.silenceLimit.total("minutes"), 30);
});

test("PORT sets the port", () => {
	const settings = readSettings({ PORT: "4271", DATABASE_FILE: otherDataFile });

	assert.equal(settings.port, 4271);
});

test("DATABASE_FILE sets the data file", () => {
	const settings = readSettings({ DATABASE_FILE: otherDataFile });

	assert.equal(settings.databaseFile, otherDataFile);
});

test("SILENCE_LIMIT_MINUTES sets the silence limit, beside another data file", () => {
	const settings = readSettings({
		DATABASE_FILE: otherDataFile,
		SILENCE_LIMIT_MINUTES: "2",
	});

	assert.equal(settings.silenceLimit.total("minutes"), 2);
});

test("a setting does not change the others", () => {
	const settings = readSettings({ PORT: "4271", DATABASE_FILE: otherDataFile });

	assert.equal(settings.databaseFile, otherDataFile);
	assert.equal(settings.silenceLimit.total("minutes"), 30);
});

test("the real record is taken by the code of the folder that service-folder names", () => {
	const settings = readSettings({ DATABASE_FILE: realRecord }, inServiceFolder);

	assert.equal(settings.databaseFile, realRecord);
});

test("the real record is refused to the code of the main folder, with its line", () => {
	const read = () => readSettings({ DATABASE_FILE: realRecord }, inMainFolder);

	assert.throws(read, { message: REAL_RECORD_OUTSIDE_SERVICE_FOLDER });
});

test("the real record is refused to a worktree whose name ends in -service too", () => {
	const read = () =>
		readSettings(
			{ DATABASE_FILE: realRecord },
			{
				codeFolder: join(home, "code/agents-portal-x-service"),
				homeFolder: home,
			},
		);

	assert.throws(read, { message: REAL_RECORD_OUTSIDE_SERVICE_FOLDER });
});

test("the real record is refused to the service's folder of a second clone", () => {
	const read = () =>
		readSettings(
			{ DATABASE_FILE: realRecord },
			{
				codeFolder: join(home, "trial/agents-portal-service"),
				homeFolder: home,
			},
		);

	assert.throws(read, { message: REAL_RECORD_OUTSIDE_SERVICE_FOLDER });
});

test("the real record is taken by the service's folder reached through a symbolic link", () => {
	const link = join(home, "link-to-service");
	symlinkSync(serviceFolder, link);

	const settings = readSettings(
		{ DATABASE_FILE: realRecord },
		{ codeFolder: `${link}/`, homeFolder: home },
	);

	assert.equal(settings.databaseFile, realRecord);
});

test("the real record named with relative parts is refused outside the service's folder", () => {
	const read = () =>
		readSettings(
			{ DATABASE_FILE: join(recordFolder, "../agents-portal/./portal.sqlite") },
			inMainFolder,
		);

	assert.throws(read, { message: REAL_RECORD_OUTSIDE_SERVICE_FOLDER });
});

test("the real record named through a symbolic link is refused outside the service's folder", () => {
	const link = join(home, "record");
	symlinkSync(recordFolder, link);

	const read = () =>
		readSettings({ DATABASE_FILE: join(link, "portal.sqlite") }, inMainFolder);

	assert.throws(read, { message: REAL_RECORD_OUTSIDE_SERVICE_FOLDER });
});

test("the real record named through a link followed by .. is refused outside the service's folder", () => {
	mkdirSync(join(home, ".local/share/beside"));
	mkdirSync(join(home, "x"));
	symlinkSync(join(home, ".local/share/beside"), join(home, "x/link"));

	const read = () =>
		readSettings(
			{
				DATABASE_FILE: `${join(home, "x/link")}/../agents-portal/portal.sqlite`,
			},
			inMainFolder,
		);

	assert.throws(read, { message: REAL_RECORD_OUTSIDE_SERVICE_FOLDER });
});

test("a hard link to the real record is the real record", () => {
	writeFileSync(realRecord, "");
	linkSync(realRecord, join(home, "copy.sqlite"));

	const read = () =>
		readSettings({ DATABASE_FILE: join(home, "copy.sqlite") }, inMainFolder);

	assert.throws(read, { message: REAL_RECORD_OUTSIDE_SERVICE_FOLDER });
});

for (const file of [
	"file:/tmp/check/portal.sqlite",
	"file:portal.sqlite?mode=ro",
]) {
	test(`a DATABASE_FILE of ${file} is refused with its line`, () => {
		const read = () => readSettings({ DATABASE_FILE: file }, inServiceFolder);

		assert.throws(read, {
			message:
				"DATABASE_FILE takes the path of a file, not an address that starts with file:",
		});
	});
}

test("file: before the real record is refused from a build folder", () => {
	const read = () =>
		readSettings({ DATABASE_FILE: `file:${realRecord}` }, inMainFolder);

	assert.throws(read, /not an address that starts with file:/);
});

test("the real record is refused when service-folder is missing, and the line names it and install", () => {
	const whereabouts = homeWithFile(() => {});

	const read = () =>
		readSettings({ DATABASE_FILE: realRecordOf(whereabouts) }, whereabouts);

	assert.throws(read, {
		message: `DATABASE_FILE names the real record, but ${whereabouts.homeFolder}/.local/share/agents-portal/service-folder does not say which folder's code opens it; run: bash tools/portal-service.sh install`,
	});
});

test("the real record is refused when service-folder cannot be read", () => {
	const whereabouts = homeWithFile((file) => mkdirSync(file));

	const read = () =>
		readSettings({ DATABASE_FILE: realRecordOf(whereabouts) }, whereabouts);

	assert.throws(read, /does not say which folder's code opens it/);
});

test("the real record is refused when service-folder holds whitespace alone", () => {
	const whereabouts = homeWithFile((file) => writeFileSync(file, " \n"));

	const read = () =>
		readSettings({ DATABASE_FILE: realRecordOf(whereabouts) }, whereabouts);

	assert.throws(read, /does not say which folder's code opens it/);
});

test("the same place under another home folder is not the real record", () => {
	const settings = readSettings(
		{ DATABASE_FILE: "/home/bert/.local/share/agents-portal/portal.sqlite" },
		inMainFolder,
	);

	assert.equal(
		settings.databaseFile,
		"/home/bert/.local/share/agents-portal/portal.sqlite",
	);
});

test("XDG_DATA_HOME does not move the real record", () => {
	const read = () =>
		readSettings(
			{ DATABASE_FILE: realRecord, XDG_DATA_HOME: join(home, "data") },
			inMainFolder,
		);

	assert.throws(read, { message: REAL_RECORD_OUTSIDE_SERVICE_FOLDER });
});

test("a record in the place of XDG_DATA_HOME is a file of its own", () => {
	const file = join(home, "data/agents-portal/portal.sqlite");

	const settings = readSettings(
		{ DATABASE_FILE: file, XDG_DATA_HOME: join(home, "data") },
		inMainFolder,
	);

	assert.equal(settings.databaseFile, file);
});

// Dead sessions are worked out from the log on every read, so another limit
// would read the real record's past differently, and add events to it that
// the 30 minutes cannot explain.
test("a silence limit on the real record is refused in the service's folder, and the refusal asks for DATABASE_FILE", () => {
	const read = () =>
		readSettings(
			{ DATABASE_FILE: realRecord, SILENCE_LIMIT_MINUTES: "2" },
			inServiceFolder,
		);

	assert.throws(read, {
		message:
			"SILENCE_LIMIT_MINUTES needs DATABASE_FILE to name a file other than the real record, which is worked out with 30 minutes",
	});
});

test("a silence limit of a day is taken", () => {
	const settings = readSettings({
		DATABASE_FILE: otherDataFile,
		SILENCE_LIMIT_MINUTES: "1440",
	});

	assert.equal(settings.silenceLimit.total("minutes"), 1440);
});

const badLimits = ["0", "-5", "1.5", "soon", "", "1441", "200000000000"];
for (const value of [...badLimits, "99999999999999999999"]) {
	test(`a silence limit of "${value}" is refused by the variable's name`, () => {
		const read = () =>
			readSettings({
				DATABASE_FILE: otherDataFile,
				SILENCE_LIMIT_MINUTES: value,
			});

		assert.throws(read, /SILENCE_LIMIT_MINUTES/);
	});
}

test("the highest port, 65535, is taken", () => {
	const settings = readSettings({
		PORT: "65535",
		DATABASE_FILE: otherDataFile,
	});

	assert.equal(settings.port, 65535);
});

for (const value of ["0", "-1", "80.5", "http", "", "65536", "70000"]) {
	test(`a port of "${value}" is refused by the variable's name`, () => {
		const read = () =>
			readSettings({ PORT: value, DATABASE_FILE: otherDataFile });

		assert.throws(read, /PORT/);
	});
}

test("an empty data file is refused by the variable's name", () => {
	const read = () => readSettings({ DATABASE_FILE: "" });

	assert.throws(read, /DATABASE_FILE/);
});

test("with no TELEGRAM_API_URL, Telegram is reached at https://api.telegram.org", () => {
	const settings = readSettings({ DATABASE_FILE: otherDataFile });

	assert.equal(settings.telegramApiUrl, "https://api.telegram.org");
});

for (const address of ["http://127.0.0.1:4999", "https://telegram.test"]) {
	test(`TELEGRAM_API_URL takes ${address}`, () => {
		const settings = readSettings({
			TELEGRAM_API_URL: address,
			DATABASE_FILE: otherDataFile,
		});

		assert.equal(settings.telegramApiUrl, address);
	});
}

test("every / at the end of TELEGRAM_API_URL is taken off", () => {
	const settings = readSettings({
		TELEGRAM_API_URL: "http://127.0.0.1:4999/stand-in//",
		DATABASE_FILE: otherDataFile,
	});

	assert.equal(settings.telegramApiUrl, "http://127.0.0.1:4999/stand-in");
});

for (const value of ["", "http://", "ftp://x", "telegram"]) {
	test(`a TELEGRAM_API_URL of "${value}" is refused with its line`, () => {
		const read = () =>
			readSettings({ TELEGRAM_API_URL: value, DATABASE_FILE: otherDataFile });

		assert.throws(read, {
			message:
				"TELEGRAM_API_URL takes an address that starts with http:// or https://",
		});
	});
}
