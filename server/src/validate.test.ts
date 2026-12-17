import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanCode, cleanName } from "./validate.js";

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
