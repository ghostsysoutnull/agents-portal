"""A stand-in for ps, for the tests of the tab's title.

It answers its calls with the answers in the file STAND_IN_PS_ANSWERS names, in
their order, and fails every call after them. Each answer is {"writes": the
text ps writes}, "fails" or "hangs". It notes each call in the file STAND_IN_PS_CALLS,
one line of JSON each: its arguments, and the process that called it.
"""

import json
import os
import sys
import time

LONGER_THAN_ANY_TEST_SECONDS = 60
FAILED = 1


def main() -> int:
    calls_file = os.environ["STAND_IN_PS_CALLS"]
    with open(os.environ["STAND_IN_PS_ANSWERS"], encoding="utf-8") as file:
        answers = json.load(file)
    with open(calls_file, "a+", encoding="utf-8") as calls:
        calls.seek(0)
        earlier = len(calls.readlines())
        calls.write(json.dumps({"args": sys.argv[1:], "caller": os.getppid()}) + "\n")
    answer = answers[earlier] if earlier < len(answers) else "fails"
    if answer == "hangs":
        time.sleep(LONGER_THAN_ANY_TEST_SECONDS)
    if answer in ("fails", "hangs"):
        return FAILED
    sys.stdout.write(answer["writes"])
    return 0


if __name__ == "__main__":
    sys.exit(main())
