import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanAccessory, cleanAvatar, cleanChat, cleanCode, cleanName, cleanSettings } from "./validate.js";

test("cleanName rejects anything that isn't a string, without crashing", () => {
  for (const bad of [undefined, null, 42, {}, [], true]) {
    assert.equal(cleanName(bad), null, `should reject ${JSON.stringify(bad)}`);
  }
});

test("cleanName trims spaces", () => {
  assert.equal(cleanName("  Leona  "), "Leona");
});

test("cleanName rejects empty and whitespace-only names", () => {
  assert.equal(cleanName(""), null);
  assert.equal(cleanName("    "), null);
});

test("cleanName allows 20 characters but not 21", () => {
  assert.equal(cleanName("a".repeat(20)), "a".repeat(20));
  assert.equal(cleanName("a".repeat(21)), null);
  assert.equal(cleanName("a".repeat(500)), null);
});

test("cleanCode rejects anything that isn't a string, without crashing", () => {
  for (const bad of [undefined, null, 42, {}, [], true]) {
    assert.equal(cleanCode(bad), null, `should reject ${JSON.stringify(bad)}`);
  }
});

test("cleanCode trims and uppercases", () => {
  assert.equal(cleanCode(" k7qx "), "K7QX");
});

test("cleanCode rejects the wrong length", () => {
  assert.equal(cleanCode(""), null);
  assert.equal(cleanCode("K7Q"), null);
  assert.equal(cleanCode("K7QXX"), null);
});

// ---------- M2 ----------

const good = { categoryId: "animals", timerSeconds: 100, rounds: 3 };

test("cleanSettings accepts every preset", () => {
  for (const timerSeconds of [0, 50, 100, 150, 200, 250]) {
    for (const rounds of [1, 3, 5]) {
      assert.deepEqual(cleanSettings({ ...good, timerSeconds, rounds }), { ...good, timerSeconds, rounds });
    }
  }
});

test("cleanSettings accepts 'not picked yet' (null) for category and timer", () => {
  const unpicked = { categoryId: null, timerSeconds: null, rounds: 3 };
  assert.deepEqual(cleanSettings(unpicked), unpicked);
});

test("cleanSettings rejects anything that isn't an object, without crashing", () => {
  for (const bad of [undefined, null, 42, "settings", true]) {
    assert.equal(cleanSettings(bad), null, `should reject ${JSON.stringify(bad)}`);
  }
});

test("cleanSettings rejects a timer that isn't a preset", () => {
  for (const timerSeconds of [1, 49, 75, 300, -50, 99999, "100", NaN, undefined]) {
    assert.equal(cleanSettings({ ...good, timerSeconds }), null, `should reject timer ${timerSeconds}`);
  }
});

test("cleanSettings rejects rounds that aren't a preset", () => {
  for (const rounds of [0, 2, 4, 6, 100, -1, "3", null, undefined]) {
    assert.equal(cleanSettings({ ...good, rounds }), null, `should reject rounds ${rounds}`);
  }
});

test("cleanSettings rejects an unknown category", () => {
  for (const categoryId of ["", "cars", "ANIMALS", 3, {}, undefined]) {
    assert.equal(cleanSettings({ ...good, categoryId }), null, `should reject category ${JSON.stringify(categoryId)}`);
  }
});

test("cleanSettings drops extra fields a cheater adds", () => {
  const sneaky = { ...good, hostId: "me", phase: "playing" };
  assert.deepEqual(cleanSettings(sneaky), good);
});

test("cleanChat trims, keeps HTML as plain characters, and rejects bad input", () => {
  assert.equal(cleanChat("  hi \n there "), "hi there");
  assert.equal(cleanChat("<b>hi</b>"), "<b>hi</b>");
  for (const bad of [null, undefined, 7, {}, [], "", "   ", "x".repeat(201)]) {
    assert.equal(cleanChat(bad), null);
  }
  assert.equal(cleanChat("x".repeat(200))?.length, 200);
});

test("cleanAvatar keeps known characters and replaces anything else", () => {
  assert.equal(cleanAvatar("fox"), "fox");
  for (const bad of ["dragon", "", null, undefined, 5, {}]) assert.equal(cleanAvatar(bad), "cat");
});

test("cleanAccessory keeps known accessories and replaces anything else with none", () => {
  assert.equal(cleanAccessory("bow tie"), "bow tie");
  for (const bad of ["sword", "", null, undefined, 5, {}]) assert.equal(cleanAccessory(bad), "none");
});
