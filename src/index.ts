import { hello, onAsked, onCommands } from "../sdk/bridge.ts";
import { keepBehind } from "./handlers/behind.ts";
import { newHook, newRule, newSkill, newSkillHere } from "./handlers/create.ts";
import { showTree, turnIdle } from "./handlers/show-tree.ts";
import * as tend from "./handlers/tend.ts";

onCommands({
  "rule-new": newRule,
  "skill-new": newSkill,
  "skill-new-here": newSkillHere,
  "hook-new": newHook,
  "sync-all": tend.syncAll,
  "sync-stop": tend.stopAll,
  "look-again": tend.lookAgain,
  "agent-pause": tend.pauseAgent,
  "agent-resume": tend.resumeAgent,
  import: tend.bringFiles,
  "skills-short": tend.showShort,
  "skills-idle": turnIdle,
  "tisty-own": tend.showOwn,
});

onAsked("events.changed", ({ kind }) => {
  if (kind === "docs" || kind === "sync") showTree();
});
onAsked("look.changed", showTree);

keepBehind();
void hello.then(showTree);
