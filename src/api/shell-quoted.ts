// Only these stand in a shell's word as they are.
const SAFE_IN_A_WORD = /^[A-Za-z0-9/._-]+$/;

// A text as the shell needs it, in the manner of Python's shlex.quote, which
// leaves a few more characters bare: as it is when it holds only letters,
// digits, /, ., _ and -, and otherwise between single quotes, with each ' in it
// written '\''.
export function shellQuoted(text: string): string {
	if (SAFE_IN_A_WORD.test(text)) {
		return text;
	}
	return `'${text.replaceAll("'", "'\\''")}'`;
}
