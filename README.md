# opticlaude

An all-in-one Claude Code optimizer. One small dispatcher checks each event, and a feature's code loads only when it is needed. Made for Windows for now; needs Node 20+ (Code Mode: 25+). Nothing else to install.

## Install

```
claude plugin marketplace add yukl1mber/opti-claude
claude plugin install opticlaude@opticlaude
```

Then type `opticlaude setup` as a normal message. This applies the settings below and disables overlapping plugins. Nothing in your settings changes until you do.

## What it does

| Feature | Wakes when |
|---|---|
| **Code Mode**: Claude reads and searches many files with one script, and only the answer enters the chat. Read-only sandbox, works in the app and the terminal | Claude needs several files at once |
| **Command filters**: 62 copied from [RTK](https://github.com/rtk-ai/rtk), plus `git`, `ls`, `grep` and `npm`. RTK itself is not needed | A successful Bash command prints over 600 characters |
| **Shrinks tool output**: minifies JSON, collapses repeats, hides lines already shown, keeps errors. The full text is saved to a file | Output is over 600 characters |
| **Repeat reads** show only what changed | A file is read again |
| **Smaller screenshots** (60% scale) | Claude takes one in the app's browser |
| **Folder map** | A session starts in a project |
| **Short answers**, quiet progress updates | A session starts |
| **Simple-code rules**, condensed from ponytail | First edit of a session |
| **Fake test alarm**: blocks the reply and makes Claude run the tests | Claude claims tests ran or passed, and they did not |
| **Memory** of past sessions, built without model tokens | Your prompt matches earlier work in that project |
| **Handoff** | Compaction, exit or usage limit |
| **Subagent model choice**: Haiku, Sonnet or the session's model | A subagent starts with no model set |
| **Main model choice**: asks Claude to switch, in the desktop app | Your message suits another model, and the chat is under 80K tokens |
| **Model line**: which model did the task, subagents included | A task ends |
| **CLAUDE.md length check** | A CLAUDE.md over 100 lines is saved |

`setup` turns on MCP tool search, short skill descriptions, fallback Claude models, and compaction at 200K tokens. It never overwrites a value you already set.

## Commands

Type these as a plain message. They use no model tokens.

| Message | Result |
|---|---|
| `opticlaude setup` | Apply the settings, disable overlapping plugins |
| `opticlaude models` | Which model did each recent task, by project |
| `opticlaude status` / `bench` | Savings so far / replay of your past sessions |
| `opticlaude off` / `on` | Restore your old settings / turn back on |
| `opticlaude remove` | Off, and the plugin disabled |

`off` restores every setting it changed, except ones you have changed since. It also works from a terminal: `node bin/opticlaude.js off`.

## Limits

- Plugins cannot switch the main session's model themselves. In the desktop app Claude is asked to do it, and the app may ask you to approve.
- Hooks cannot shorten the output of commands that fail, so those arrive in full.
- MCP servers stay connected; what sleeps is their tool definitions.
- Code Mode needs Node 25 or newer, because older versions cannot block network access. It turns itself off if your settings deny reading some files. It cannot call other MCP tools.
- `bench` measures tool output only, not system prompts, replies or images.

## Privacy

State stays in `~/.claude/opticlaude`: session digests, saved outputs (deleted after 7 days) and the settings backup. Common key and password patterns are removed from digests, but saved outputs are exact copies.

## Test

`node --test`
