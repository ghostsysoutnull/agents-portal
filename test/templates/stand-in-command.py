"""A stand-in for one command of git that moves branches a change at a time.

Each line on its input is one change, in JSON: a list of moves, each the old id,
the new id and the full name. It makes those moves with no hook, then runs the
hook reference-transaction with the word committed and a line for each move, as
git does after a change. It then writes one line of JSON: the hook's exit code
and all it wrote. It ends when its input ends. Being the hook's parent, its
process id stands for git's command.
"""

import json
import subprocess
import sys

NO_HOOKS = ["-c", "core.hooksPath=/dev/null"]
POINTER_MARK = "ref:"


def main() -> int:
    hook = sys.argv[1]
    for change in sys.stdin:
        moves = json.loads(change)
        for _old, new, name in moves:
            move(new, name)
        lines = "".join(" ".join(each) + "\n" for each in moves)
        ran = subprocess.run([hook, "committed"], input=lines, capture_output=True, text=True)
        print(json.dumps({"code": ran.returncode, "output": ran.stdout + ran.stderr}), flush=True)
    return 0


def move(new: str, name: str) -> None:
    if new.startswith(POINTER_MARK):
        git("symbolic-ref", name, new.removeprefix(POINTER_MARK))
    elif new.strip("0") == "":
        git("update-ref", "-d", name)
    else:
        git("update-ref", name, new)


def git(*arguments: str) -> None:
    subprocess.run(["git", *NO_HOOKS, *arguments], check=True)


if __name__ == "__main__":
    sys.exit(main())
