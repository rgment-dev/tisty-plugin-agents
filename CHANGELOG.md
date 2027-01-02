# Changelog

What changes in each version, for whoever uses it: the newest first, and a line for
each thing they would notice.

## Next

- You choose the folder of each assistant. Until you give one, nothing of it is read, and the
  card of a document tells only the files in the folders you gave.
- Each file of a document says by itself how it stands, and what waits for you in it opens
  there, one deleted outside Tisty included.
- Bringing what an assistant already had needs the permission to make documents, and shows
  what it brings before it does.
- «N new» is gone from the folder of each assistant: what it has and Tisty does not is listed
  when you let its folder be read.
- Whether what Tisty adds to your assistants is on shows in the sidebar once you give Agents the
  permission to see it, in Settings › Plugins.
- A skill you had chosen to leave as it was is asked about once more.
- The menu of the sidebar may not see, for up to 30 days, that you had its figures count from
  a day.
- The copies in a Linux distribution are no longer told in the card of a document: turn them on
  or off, and see whether they are up to date, in Tisty's Settings › Agents. The line Tisty 1.61
  wrote in `GEMINI.md` is told there too, with a button to take it out.
- A new hook starts with the assistants whose folder you gave, and can be for any that runs hooks.
- To register a hook you read its script and say yes to it, and then to the line that runs it in
  each assistant's file. The hooks you had registered go on as they were.
- When you approve new words for a hook that runs here, or change when it runs, the page asks at
  once for your yes to its script. Until you give it, the one before goes on running.
- Trying a hook once shows its whole script and asks for a permission of its own, and a hook says
  before you register it when the program that runs it is not on this computer.
- A hook you paused in Settings › Plugins says so, and where to resume it.
- Your hooks run only while Agents is on and may register them.
- In Factory Droid, a hook is registered once Agents can look in its folder, to check that it
  leaves none of your own without effect.
- The hooks you already have are read only in the folders you let Agents look in. When the script
  of one is anywhere else, you choose its file to bring it.
- A hook of your own that an assistant runs besides Tisty's is told as it is now, and only in the
  folders Agents may look in. One that shares its entry with others is yours to take out.
- Taking a hook out of the assistants offers to put your own entry back, and one that Tisty 1.61
  took out is given back by Tisty.
- Every permission but the one it reads your documents with can be taken away by itself.
- Pausing an assistant in Tisty's Settings shows at once in the sidebar and in the menu of its
  folder.
- The AGENTS folder fills in by itself in the sidebar when Tisty was busy as it was told.

## 0.6.1

- What an assistant asks to make opens in the same window as any other change that waits for
  you. To settle it, or what it proposes to a rule or a skill, the plugin needs only the
  permission to open what waits, and asks for it as you use it.
- Making a skill or a hook needs only the permission to make documents in the AGENTS folder.
- When there is already a skill with that name where you make one, the page says so.

## 0.6.0

- Making a rule, a skill or a hook shows it whole before it is made, and copying a rule to
  another assistant shows how that one's rule would read. Changing whom a skill is for, or what
  its header says, shows each header before and after.
- What an assistant proposes to a rule or a skill opens in the same window as any other change
  that waits for you.
- Each permission but the two it reads your documents with can be taken away by itself. What
  needs one you did not give asks for it as you use it.
- When Tisty answers no by itself to what you had already turned down, the page says so.
- Asks for nothing new when you update: the new permissions only name apart what you had
  already given.
- Asks for Tisty 1.62, for the API 1.1.

## 0.5.14

- The figures of a hook start at its last change, so what an earlier version of it did no longer
  counts. The end of their line, as in "since Dec 8", opens a menu to count the last 7 or 30
  days instead.
- That menu also counts a hook from now on, on this computer. No call is deleted: the same menu
  counts them all again.
- The dot of a hook in the sidebar warns only of what it did since its last change.

## 0.5.13

- The page of the AGENTS folder names all that waits for you: the files that changed outside
  Tisty, the texts to approve, what is still to apply on this computer and what you have to
  decide. It says that an assistant is kept up to date only when nothing of it waits.
- A hook only for this computer is under it in the sidebar, and its card says so. The card of
  a hook no longer says "Global", and the page names what is for all your computers as the
  sidebar does.
- The card of a rule for all names the assistants that do not get it.
- The skills that Claude Code does not get are given to all at once, or left as they are and
  not said again. The ones you had left so in Tisty 1.60 stay so. The sidebar leads to them.
- The page of the folder opens at once however many files there are, and says what waits as it finds
  it, without going through all of them first.
- "Look again" says how many files of your assistants are new, and offers to bring them.
- The menu of the AGENTS folder syncs, stops syncing and looks again. The one of an assistant
  brings another file, and pauses or resumes its sync.
- The sidebar leads again to Tisty's own skills and hooks, says which assistant has memory to
  bring, and lists the folders of your other computers by rules, skills, hooks and memory. It
  also says how many skills of this computer nobody used in 30 days, the same ones the page lists:
  a click puts them first, apart from the rest, and another one puts them back.
- A skill of several files says in the sidebar whom it reaches, as the ones of a single file do.
- Each copy kept of a file says when it was kept.
- A hook can be tried though its interpreter is missing: it says which one it needs.
- "New hook" offers a `.sh` first on a Mac, which runs there with nothing else installed.
- Asks for `ui.bars`, for the menu of the folder. `ui.commands` is also for what that menu runs.
- Asks for the API 1.0.0 of Tisty, which now has all that 1.1.0 added.

## 0.5.12

- Needs the API 1.1.0 of Tisty. A Tisty that lacks it goes on with 0.5.11.
- The plugin draws the whole card over each file: its title, how it stands, its buttons and
  the forms to change its header, when a hook runs and whom a skill is for.
- A document opens to be read. "Edit" opens it to write, and "Done" closes it.
- What an assistant proposes is read in the card, line by line, and approved or discarded
  there.
- Files changed outside Tisty are told in one notice, to approve or discard.
- The AGENTS folder opens a page: what waits for you, which assistants are in sync or
  paused, all it holds and the skills nobody used in 30 days. Skills and hooks are made there.
- Skills, rules, hooks and memory have an icon in the sidebar.
- The menu of these documents no longer offers a new page, a copy, other languages or the
  width. The one of the AGENTS folder no longer offers a new folder, a new name, moving it
  or exporting it for Tisty.
- When an assistant waits for your yes to get your skills, the page of the folder and the card
  of a skill lead to Settings, where you give it. The sidebar no longer asks.
- Asks for `agents.import`, which you can refuse, to offer you the files your assistants
  already have and Tisty does not.
- `agents.write` is also for approving the rule or skill an assistant proposes, and for
  pausing the sync. `agents.resolve` is also for the changes that wait for your yes, and
  `agents.hooks` for changing when a hook runs. `ui.trees`, `ui.open` and `ui.copy` are also for the page of the folder,
  the earlier versions of a file, the settings of your assistants and the link to a document.

## 0.5.11

- The package is built without reading what it does not carry.

## 0.5.10

- Does the same as 0.5.8: only its version number changes here.

## 0.5.9

- Does the same as 0.5.8: only its version number changes here.

## 0.5.8

- The first version published from a repository of its own. It does the same as the one
  that came with Tisty.
- Each permission says all that it is for.
- The description says when Tisty asks before it writes, and when it does not ask again.
