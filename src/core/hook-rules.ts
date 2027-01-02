import type { HookEvent, HookTools } from "tisty-api";

export const onTools = (event: HookEvent): boolean =>
  event === "before-tool" || event === "after-tool";

export const SHORT_ON_EVERY_TOOL = 5;

interface Timed {
  readonly event: HookEvent;
  readonly tools: HookTools;
  readonly timeoutSeconds: number;
}

export const isShort = ({ event, tools, timeoutSeconds }: Timed): boolean =>
  onTools(event) && tools === "any" && timeoutSeconds < SHORT_ON_EVERY_TOOL;
