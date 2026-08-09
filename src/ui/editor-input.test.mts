import assert from "node:assert/strict";
import test from "node:test";

import { isTrailingVoiceShortcut } from "./editor-input.ts";

test("opens the Voice sheet when @ is typed at the start of a trailing line", () => {
  assert.equal(isTrailingVoiceShortcut("", "@"), true);
  assert.equal(isTrailingVoiceShortcut("First line\n", "First line\n@"), true);
});

test("does not treat ordinary edits or pasted text as the Voice shortcut", () => {
  assert.equal(isTrailingVoiceShortcut("hello", "hello@"), false);
  assert.equal(isTrailingVoiceShortcut("", "@pasted"), false);
  assert.equal(isTrailingVoiceShortcut("First line\n", "First line\n@@"), false);
});
