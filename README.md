# Agents

Tisty's official plugin for assistants: their rules, skills, hooks and memory,
kept in the AGENTS folder. Tisty asks before it writes to an assistant's files, and
then keeps up to date the rules and skills the person chose to sync.

- Over each file, a card: whom it reaches, where it is written and how it stands, and
  how much a skill or a hook is used.
- When a file changed outside Tisty, see there what changed, and approve it or discard it.
- Copy a rule to an assistant, change whom a skill is for, register a hook,
  try it once or take it out.
- In the sidebar, the AGENTS folder by skills, rules and hooks.

Tisty draws the first line of the card, every question and every row: what the
plugin asks to write outside Tisty waits for a yes to what Tisty shows. What the
person changes in a synced rule or skill is written by Tisty itself, with no new
question. The plugin never reaches the network and brings no libraries. Turned off,
the files already written stay as they are.

## What is where

Read `manifest.json` first: what the plugin is, what it adds to Tisty and each
permission it asks for, with its reason.

```text
manifest.json     what it is, what it adds and what it asks for
CHANGELOG.md      what changes in each version, for whoever uses it
locales/          what Tisty says of it without opening it, by language
guide*.md         what an assistant reads of it, behind mcp.guide
src/
  index.ts        behind the window: the commands of the sidebar and when it changes
  handlers/       create.ts makes what each + asks for; show-tree.ts tells the rows
  card.ts         the card: joins what is read with what is drawn and what a person can do
  card.css        the sheets of ui/, one for each part, over what sdk/look.css gives
  ui/             the card: draws what it is given, and never calls Tisty
    facts.ts      whom it reaches, where it is written and how it stands
    notice.ts     the box of a change that waits for a yes or a no, whoever made it
    outside.ts    what that box says and does of the files changed outside Tisty
    hook-*.ts     where a hook runs, its grade, one try and the entry it came from
    parts.ts      a line, a button and what more than one of the others draws
    folding.ts    what opens under a button, and Escape
    saying/       the sentences that need both a rule and the words
  api/            the calls to Tisty, by name; card.ts and sidebar.ts read all of theirs
  core/           its own rules, with no screen and no Tisty
  words/          what the card says, by language, its dates and its numbers
tests/            unit, integration and e2e, in Node and in a real browser
sdk/              how it talks to Tisty and looks like it: do not edit it
package/          what the build leaves, out of git
```

## How it acts

1. Tisty opens the card with the document it is over, and tells it again each time
   that changes. `src/card.ts` reads it through `src/api/card.ts`; of several
   answers on the way, only the last one asked for counts.
2. `src/ui/card.ts` draws what there is now. Each part makes its elements once and
   changes only what differs, so the focus, what is selected and what is open stay
   where they were.
3. A person presses a button. The part calls one of the actions `src/card.ts` gave
   it, and Tisty is asked within that same click: later than a second, it takes
   no question. Meanwhile what writes is disabled.
4. Tisty asks the person. When it is done, the card reads its document again and
   tells the sidebar its rows.

Whatever Tisty refuses is said on the card, in Tisty's own words when it sends
them. What was read before stays, and what could not be read can be tried again.

## Work on it

You need [Node](https://nodejs.org) 22.18 or later, and Edge or Chrome. You do not need
Tisty's code.

```sh
npm ci
npm run build    # leaves the plugin in package/, which is not kept in git
npm run check    # everything a plugin has to pass, with its tests
```

Tisty does not install this one from its folder: its id is kept for the one Tisty signs.
To see it in the app, take a clone of [Tisty](https://github.com/rgment-dev/Tisty) and zip what
`package/` holds, with `manifest.json` at the root, as
`app/src-tauri/officials-published/agents-<version>.zip` there. Write that version and the sha256 of
the file for `agents` in `app/src-tauri/officials.json`, and build it. Commit neither of the two.

What comes from Tisty is `sdk/`, and nobody edits it here. `npm run update` brings the
last one Tisty published, with its types, its rules and the languages it speaks: run
`npm run check` after it, which says what this plugin still lacks.

The rules for whoever changes it, people and coding agents alike, are in
[AGENTS.md](AGENTS.md).

## Make a new version

A version is published once: to change anything, make another.

1. **Raise the number,** in a branch, with what changes. The first line writes it in
   `package.json` and its lock; write the same one in `version`, in `manifest.json`, and
   say what changes in `CHANGELOG.md`, under `## 1.2.3`: each new permission, each new
   site it talks to and all that it does in another way.

   ```sh
   npm version 1.2.3 --no-git-tag-version
   npm run check
   ```

2. **Bring it to `main`** with a pull request, and wait for *Check* to end well on `main`
   itself. It runs the tests, and nobody runs them again after it.
3. **Tag that same commit,** once every check it has is green:

   ```sh
   git switch main
   git pull
   git tag v1.2.3
   git push origin v1.2.3
   ```

4. **Propose it in Tisty,** with a pull request that changes two files of
   `community-plugins/rgment-dev/agents/`: `manifest.json`, byte for byte the one of
   that tag, and `source.json`, with the commit, the number of this repository and the
   number of its account. These say the three, in that order:

   ```sh
   git rev-parse "v1.2.3^{commit}"
   gh api repos/rgment-dev/tisty-plugin-agents --jq '.id, .owner.id'
   ```

   [Its guide](https://github.com/rgment-dev/Tisty/blob/main/community-plugins/README.md)
   says how to write that pull request, with images or a video of the plugin. Nothing is
   skipped for being Tisty's own: a first version waits for the label `plugin: run`, and
   every one passes the same checks.
5. **Approve the signature** in
   [tisty-plugins](https://github.com/rgment-dev/tisty-plugins/actions), once it has
   built and checked it. It makes the only `.zip` there is.
6. **Take it into the installer** of the next Tisty: `app/src-tauri/officials.json` names
   the version it carries, with the SHA-256 of that `.zip`.

## License

[MIT with the AI Reciprocity Terms 1.0](LICENSE). `sdk/` is the template's, and
stays under MIT alone.

Some of its styles and pieces began in Tisty's own window, which is
AGPL-3.0-only; its author gives these copies under this license. The icons are
Lucide's, under the ISC License: [icons-notice.txt](icons-notice.txt).

The French words began in the translation of Tisty by
[sebasconvert-tech](https://github.com/sebasconvert-tech).

AI reciprocity (training, research, and study): see [ART.md](ART.md).
