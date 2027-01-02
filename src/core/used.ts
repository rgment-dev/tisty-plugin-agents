/** What is asked for as it is used, each by a call that needs it. */
export const USED_BY = {
  "docs.add": "docs.create",
  "docs.organize": "docs.setFields",
  "reviews.read": "reviews.list",
  "history.read": "history.list",
  "history.restore": "history.restore",
  "mirror.out": "mirror.set",
  "processes.keep": "processes.list",
  "processes.run": "processes.run",
  "agents.hooks": "agents.getHook",
  "files.read": "files.list",
  "activity.read": "activity.get",
  "store.own": "store.set",
  "ui.open": "ui.open",
  "ui.copy": "ui.copy",
} as const;

export type Used = keyof typeof USED_BY;
export const USED = Object.keys(USED_BY) as Used[];
