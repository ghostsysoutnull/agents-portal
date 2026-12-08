"""Runs the tab's title script with its write of the title cut short, for a test.

    python3 partial-write.py <script> <bytes> <arguments of the script...>

A terminal takes part of a write only when it is all but full, which a test
cannot bring about on a pty without failing at random. So the script's write
of the title writes only its first <bytes> bytes, for real, and says so;
every other write is the script's own.
"""

import importlib.util
import os
import sys

TITLE_START = b"\x1b]0;"


def main(script: str, first_bytes: int, arguments: list) -> int:
    real_write = os.write

    def write_in_part(device: int, data: bytes) -> int:
        is_title = data.startswith(TITLE_START)
        return real_write(device, data[:first_bytes] if is_title else data)

    specification = importlib.util.spec_from_file_location("tab_title", script)
    module = importlib.util.module_from_spec(specification)
    specification.loader.exec_module(module)
    os.write = write_in_part
    return module.main(arguments)


if __name__ == "__main__":
    sys.exit(main(sys.argv[1], int(sys.argv[2]), sys.argv[3:]))
