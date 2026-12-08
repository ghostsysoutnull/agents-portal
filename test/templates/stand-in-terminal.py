"""A terminal of its own, for the tests of the tab's title: a real pty.

It opens a pty and prints its name as ps writes it, such as pts/6. Given
"locked", it takes every permission off the device; given "full", it fills
what the device holds until a write would wait. Once a line comes on its
standard input, it prints, in hex, the bytes the device was written since it
opened, and ends.
"""

import os
import pty
import select
import sys
import time
import tty

DEVICE_FOLDER = "/dev/"
CHUNK = 4096
TRIES_WHILE_FULL = 5
PAUSE_SECONDS = 0.02
QUIET_SECONDS = 0.2


def main(mode: str) -> None:
    master, device = pty.openpty()
    tty.setraw(device)
    name = os.ttyname(device)
    if mode == "locked":
        os.chmod(name, 0)
    if mode == "full":
        fill(name)
    print(name.removeprefix(DEVICE_FOLDER), flush=True)
    sys.stdin.readline()
    print(read_all(master).hex(), flush=True)


def fill(name: str) -> None:
    """Writes until a write would wait, again and again, as the pty moves its bytes on in its own time."""
    writer = os.open(name, os.O_WRONLY | os.O_NONBLOCK)
    for size in (CHUNK, 1):
        tries = 0
        while tries < TRIES_WHILE_FULL:
            try:
                os.write(writer, b"x" * size)
                tries = 0
            except BlockingIOError:
                tries += 1
                time.sleep(PAUSE_SECONDS)
    os.close(writer)


def read_all(master: int) -> bytes:
    """What the device was written, once nothing more comes for a while."""
    read = b""
    while select.select([master], [], [], QUIET_SECONDS)[0]:
        read += os.read(master, CHUNK)
    return read


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "open")
