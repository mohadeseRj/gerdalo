import test from "node:test";
import assert from "node:assert/strict";
import { submitOnce } from "./submit-once.ts";

test("one submission per form until completion, including failure and retry", async () => {
  const submit = submitOnce();
  let requests = 0;
  let finish!: () => void;
  const first = submit(() => new Promise<void>(resolve => {
    requests++;
    finish = resolve;
  }));
  await submit(() => { requests++; });
  assert.equal(requests, 1);
  finish();
  await first;
  await assert.rejects(submit(async () => { throw new Error("failed"); }));
  await submit(() => { requests++; });
  assert.equal(requests, 2);
});
