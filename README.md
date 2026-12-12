# Agents Portal

Your agents go on where the last session stopped, and you see what they did, what it
cost and what went wrong.

A portal for developers who run Claude Code agents on their own projects. It runs on your
machine, and your agents use it by themselves.

![The Activity page: the live sessions side by side on a timeline, and the work items under way](site/pictures/activity.png)

## What it needs

You need Linux, or Windows with WSL, with systemd, git, curl, Python 3.9 or newer and
Claude Code. The portal runs on your own machine, and sends nothing outside it unless you
connect Telegram.

## Install it

1. Clone the repository.

   ```bash
   git clone https://github.com/ghostsysoutnull/agents-portal.git
   cd agents-portal
   ```

2. Install the Node the portal needs, in your home folder and with no sudo.

   ```bash
   bash tools/install-node.sh
   ```

3. Install the portal as a service of your user, and start it. With no systemd the
   command says so, and names the one to run in a terminal instead. It makes a second
   folder beside the clone, `agents-portal-service`, which holds the code the portal
   runs.

   ```bash
   bash tools/portal-service.sh install
   ```

4. In a repository of your own, say this one line to your agent in Claude Code.

   ```text
   Run `curl -s http://127.0.0.1:4270/setup` and follow it.
   ```

5. Start a new session there and type `/lead`. Your project is on
   <http://127.0.0.1:4270>.

## Answer from your phone

To answer from your phone, connect a Telegram bot of your own. Make the bot first: open a
chat with `@BotFather` on Telegram, send `/newbot`, and answer its two questions. It
gives you the bot's key. Then, in the portal's folder, the one you cloned, run:

```bash
bash tools/telegram.sh connect
```

It asks for the key, then asks you to send your bot any message. Turn Telegram on for a
project with the button at the top of its Activity page.
[Running the portal](docs/running/running.md), "Telegram", has the rest.

## More

- [The site](https://ghostsysoutnull.github.io/agents-portal/): what the portal does, with
  pictures and the figures of its own build.
- Help: the link "Help" on every page of the portal, or [the same texts here](docs/help/).
- [The docs](docs/): the vision, the scope, the design and how the portal is run.

## Licence

MIT. See [LICENSE](LICENSE).
