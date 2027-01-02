# Agents

The rules, skills, hooks and memory of your assistants, in one folder of
[Tisty](https://www.tisty.app/).

- Each file has a card: whom it reaches, where it is written, whether it is up to
  date and how much a skill or a hook is used.
- When a file changed outside Tisty, or an assistant proposes a change, you see it line
  by line and approve it or discard it.
- The folder opens a page: what waits for you, which assistants are in sync or paused,
  and all it holds.
- You can copy a rule to another assistant, change whom a skill is for, and register,
  try or remove a hook.

It is one of Tisty's official plugins, and comes with it, turned on.

## Your files

- You choose the folder of each assistant. Nothing in it is read until you do.
- Tisty asks before it writes to an assistant's files. If you choose to sync a rule
  or a skill, its next changes are written without asking again.
- You say yes to the script of a hook before any assistant runs it, and again when its
  words change.
- If you turn the plugin off, the files already written stay as they are, and your hooks
  do not run until you turn it on again.
- It never connects to the internet and includes no libraries.

## Develop

Requires [Node.js](https://nodejs.org) 22.18 or later, and Edge or Chrome for the
tests.

```sh
npm ci
npm run build    # builds the plugin in package/
npm run check    # runs the tests and every check of the directory
npm run update   # brings the latest sdk/
```

Tisty reserves the id of this plugin, so **Install it from its folder** does not
accept it. To see it in the app,
[build Tisty with it](https://github.com/rgment-dev/Tisty/blob/main/CONTRIBUTING.md#the-official-plugins).

## The code

| Where | What it has |
| :-- | :-- |
| `manifest.json` | What the plugin adds and each permission, with its reason |
| `src/card.ts` | The card over each file |
| `src/folder.ts` | The page of the folder |
| `src/index.ts`, `src/handlers/` | The commands and the rows of the sidebar |
| `guide*.md` | What an assistant reads about the plugin |
| `src/ui/` | What is drawn. It never calls Tisty. |
| `src/api/` | The calls to Tisty |
| `src/core/` | The plugin's own rules, with no screen and no Tisty |
| `src/words/`, `locales/` | The texts, in each language |
| `sdk/` | Comes from Tisty. Do not edit it. |

Before changing anything, read [AGENTS.md](AGENTS.md). To make your own plugin,
start with [Create your first plugin](https://plugins.tisty.app/first-plugin).

## Publish a version

It goes through the same review as any other plugin.

1. [Propose it](https://plugins.tisty.app/propose) the first time, or publish a
   [new version](https://plugins.tisty.app/versions). Its folder is
   `community-plugins/rgment-dev/agents/`.
2. Approve its signature in
   [tisty-plugins](https://github.com/rgment-dev/tisty-plugins/actions).
3. [Fix the version](https://github.com/rgment-dev/Tisty/blob/main/CONTRIBUTING.md#the-official-plugins)
   that the next Tisty includes.

## License

[MIT with the AI Reciprocity Terms 1.0](LICENSE). `sdk/` is the template's, and
stays under MIT alone.

Some of its styles and pieces began in Tisty's own window, which is
AGPL-3.0-only; its author gives these copies under this license. The icons are
Lucide's, under the ISC License: [icons-notice.txt](icons-notice.txt).

The French words began in the translation of Tisty by
[sebasconvert-tech](https://github.com/sebasconvert-tech).

AI reciprocity (training, research, and study): see [ART.md](ART.md).
