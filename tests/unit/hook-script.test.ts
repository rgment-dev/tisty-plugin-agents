import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { misreadAs, scriptIn } from "../../src/core/hook-script.ts";

const headed = (script: string, fence = "```") =>
  `---\nagent: global/hook/guard.sh\n---\n${fence}sh\n${script}${fence}\n`;

describe("the script of a hook", () => {
  it("is what its document has between the fences", () => {
    assert.equal(scriptIn(headed("exit 2\n"), { flags: [] }), "exit 2\n");
    assert.equal(scriptIn(headed("a='```'\n", "````"), { flags: [] }), "a='```'\n");
  });

  it("is byte by byte what its file was", () => {
    const body = headed("one\ntwo\n");
    assert.equal(scriptIn(body, { flags: ["crlf"] }), "one\r\ntwo\r\n");
    assert.equal(scriptIn(body, { flags: ["open-end"] }), "one\ntwo");
    assert.equal(scriptIn(body, { flags: ["bom"] }), "\ufeffone\ntwo\n");
  });

  it("is none where the document holds anything else", () => {
    for (const body of ["exit 2\n", "```sh\nexit 2\n", "```sh\nexit 2```\n", "```sh\n\n```\n"])
      assert.equal(scriptIn(body, { flags: [] }), null, body);
  });

  it("tells the encoding Python would refuse it in", () => {
    const named = (line: string) => misreadAs("guard.py", `#!/usr/bin/python\n${line}\nprint(1)\n`);
    assert.equal(named("# -*- coding: latin-1 -*-"), "latin-1");
    assert.equal(named("# coding=utf8"), "utf8");
    assert.equal(named("# -*- coding: UTF_8 -*-"), null);
    assert.equal(named("coding = 1"), null);
    assert.equal(misreadAs("guard.sh", "# coding: latin-1\n"), null);
  });
});
