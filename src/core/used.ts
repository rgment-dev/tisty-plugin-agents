/** What is asked for as it is used, each by a call that needs it. */
export const USED_BY = {
  "docs.add": "docs.create",
  "reviews.read": "reviews.list",
  "history.read": "history.list",
  "history.restore": "history.restore",
  "agents.write": "agents.setHere",
  "agents.hooks": "agents.getHook",
  "agents.resolve": "agents.getChanges",
  "agents.import": "agents.openImport",
  "activity.read": "activity.get",
  "store.own": "store.set",
  "ui.open": "ui.open",
  "ui.copy": "ui.copy",
} as const;

export type Used = keyof typeof USED_BY;
export const USED = Object.keys(USED_BY) as Used[];
