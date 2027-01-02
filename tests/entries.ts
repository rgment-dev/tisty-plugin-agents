import type { AsideCard } from "tisty-api";
import type { Answers } from "../sdk/simulated.mjs";
import { filesIn, hookDoc } from "./agents.ts";
import { GIVEN, type HookWorld, registered, registeredWorld } from "./hooked.ts";

export const SETTINGS = { place: "claude", file: "settings.json" };
export const ITEM = { matcher: "^(Bash|PowerShell)$", hooks: [{ type: "command", command: "bash ~/.claude/hooks/guard.sh" }] };
export const PART = { at: "hooks.PreToolUse", kind: "item" } as const;
export const ASIDE: AsideCard = { aside: "a1", asideAt: "2026-07-22T12:00:00.000Z", asideSaid: "", of: SETTINGS, part: PART, says: JSON.stringify(ITEM) };

const files = (items: readonly unknown[], script = "exit 0\n") => ({
  "claude/settings.json": JSON.stringify({ hooks: { PreToolUse: items } }),
  "claude/hooks/guard.sh": script,
});
/** The folders of its assistants, which may be looked in too. */
export const looked = {
  ...GIVEN,
  places: GIVEN.places.map((one) => ({ ...one, uses: [...one.uses, "read" as const] })),
};
export const readWorld = (over: Partial<HookWorld> = {}) => registeredWorld({ known: (hook) => registered(hook, null, looked), ...over });

/** What is in the files, and what was taken out of them. */
export const telling =
  (said: () => { readonly items?: readonly unknown[]; readonly out?: readonly AsideCard[]; readonly script?: string }) =>
  (): Answers => {
    const told = () => filesIn(files(said().items ?? [], said().script));
    return {
      "files.list": (args) => (told()["files.list"] as (args: object) => never)(args),
      "files.read": (args) => (told()["files.read"] as (args: object) => never)(args),
      "files.listAside": () => ({ items: said().out ?? [], next: null }),
    };
  };

/** A hook registered in folders that may be looked in. */
export const readShown = () => ({ shown: hookDoc(), hooked: readWorld() });
