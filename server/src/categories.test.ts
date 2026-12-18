import { test } from "node:test";
import assert from "node:assert/strict";
import { CATEGORIES } from "@card-guess/shared";

test("every built-in category has exactly 24 cards", () => {
  for (const c of CATEGORIES) assert.equal(c.items.length, 24, `${c.name} has ${c.items.length}`);
});

test("no category has the same item twice", () => {
  for (const c of CATEGORIES) {
    const lower = c.items.map((i) => i.toLowerCase());
    assert.equal(new Set(lower).size, lower.length, `${c.name} has a duplicate`);
  }
});

test("category ids are unique", () => {
  const ids = CATEGORIES.map((c) => c.id);
  assert.equal(new Set(ids).size, ids.length);
});
