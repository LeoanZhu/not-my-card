import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { CATEGORIES } from "@card-guess/shared";

test("every built-in category has exactly 24 cards", () => {
  for (const c of CATEGORIES) assert.equal(c.items.length, 24, `${c.name} has ${c.items.length}`);
});

test("the packs of a game include everyone, each with their own picture", () => {
  for (const [group, count] of [["League of Legends", 173], ["TFT Set 19", 94], ["Valorant", 30]] as const) {
    const packs = CATEGORIES.filter((c) => c.group === group);
    assert.equal(new Set(packs.flatMap((c) => c.items)).size, count);
    assert.equal(new Set(packs.flatMap((c) => c.art!.map((a) => a.photo!.url))).size, count);
  }
});

test("no category has the same item twice", () => {
  for (const c of CATEGORIES) {
    const lower = c.items.map((i) => i.toLowerCase());
    assert.equal(new Set(lower).size, lower.length, `${c.name} has a duplicate`);
  }
});

test("a category with its own art has some for every card", () => {
  for (const c of CATEGORIES) if (c.art) assert.deepEqual(c.art.map((a) => a.item), c.items);
});

test("category ids are unique", () => {
  const ids = CATEGORIES.map((c) => c.id);
  assert.equal(new Set(ids).size, ids.length);
});

test("every NBA and K-pop card has its photo file, a credit and a link", () => {
  const packs = CATEGORIES.filter((c) => c.art?.[0].photo?.url.startsWith("/cards/photos/"));
  assert.equal(packs.length, 3);
  for (const c of packs) {
    for (const { item, photo } of c.art!) {
      assert.ok(existsSync(new URL(`../../client/public${photo!.url}`, import.meta.url)), `no photo of ${item}`);
      assert.match(photo!.credit, /.+, .+/);
      assert.match(photo!.page, /^https:\/\/commons\.wikimedia\.org\//);
    }
  }
});
