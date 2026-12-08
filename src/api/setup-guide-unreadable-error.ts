export class SetupGuideUnreadableError extends Error {
	constructor(file: string, reason: string) {
		super(
			`The portal cannot read its setup guide ${file} (${reason}): check that the file is in the portal's folder and can be read.`,
		);
	}
}
