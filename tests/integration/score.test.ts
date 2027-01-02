import assert from "node:assert/strict";
import { test } from "node:test";
import { registeredWorld } from "../hooked.ts";
import { card, fullActivity, hookDoc, says } from "../agents.ts";

test("the details of a grade tell each part, what Tisty noticed, the time and each version", async (t) => {
  const shown = hookDoc();
  const hooked = registeredWorld();
  const { frame, press } = await card(t, { shown, hooked, activity: fullActivity() });
  await says(frame, "2 of 5");
  await says(frame, "before: 4");
  assert.equal(await frame.locator(".bars svg").count(), 1);
  assert.equal(await frame.locator(".dots.low").count(), 1);
  await press("Details");
  const sections = await frame
    .locator(".details section")
    .evaluateAll((all) => all.map((one) => one.getAttribute("aria-label")));
  assert.deepEqual(sections, [
    "What Tisty noticed",
    "Where its time goes",
    "The slowest calls",
    "What went through unchecked",
    "By place",
    "By version",
  ]);
  for (const said of [
    "Set its tools to Terminal with Change.",
    "Its script reads like it holds a credential.",
    "and 3 more tools (40 calls, 9 s)",
    "2 cut at their deadline · 1 with an error",
    "Ubuntu · WSL · 40 calls",
    "The latest to run · 2 of 5 · 40 calls",
    "An earlier one (since Jun 1) · no rating · 200 calls",
  ])
    await says(frame, said);
});
