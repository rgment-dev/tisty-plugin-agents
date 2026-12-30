// Written by scripts/plugin-kit.mjs from the contract of the plugin API: do not edit.

export type Does = "reads" | "writes" | "asks";

// By area, since a whole name in quotes counts as a call the plugin makes.
const DOES: Readonly<Record<string, Readonly<Record<string, Does>>>> = {
  activity: {
    get: "reads",
  },
  clock: {
    list: "reads",
    set: "writes",
  },
  device: {
    record: "asks",
  },
  docs: {
    createFolder: "writes",
    move: "writes",
    setFields: "writes",
  },
  drafts: {
    drop: "writes",
    get: "reads",
    hold: "writes",
    save: "writes",
  },
  files: {
    add: "writes",
    list: "reads",
    read: "asks",
  },
  history: {
    compare: "asks",
    get: "asks",
    keep: "writes",
    list: "reads",
    restore: "asks",
  },
  live: {
    drop: "reads",
    watch: "reads",
  },
  mirror: {
    drop: "asks",
    list: "reads",
    pause: "writes",
    run: "asks",
    set: "asks",
  },
  network: {
    askSite: "asks",
    signIn: "asks",
  },
  places: {
    ask: "asks",
    list: "reads",
  },
  processes: {
    keep: "asks",
  },
  reviews: {
    drop: "writes",
    list: "reads",
    open: "asks",
    propose: "writes",
  },
  store: {
    getAll: "reads",
  },
  tasks: {
    close: "writes",
    update: "writes",
  },
};

/** What `method` does, or null for one of the first version. */
export const doesOf = (method: string): Does | null => {
  const [area = "", call = ""] = method.split(".");
  return DOES[area]?.[call] ?? null;
};
