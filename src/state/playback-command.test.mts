import assert from "node:assert/strict";
import test from "node:test";

import {
  didPlaybackJustFinish,
  INITIAL_PLAYBACK_COMMAND_STATE,
  isCurrentPlaybackCommand,
  nextPlaybackCommand,
  pausePlaybackCommand,
} from "./playback-command.ts";

test("only treats the rising edge as a new playback completion", () => {
  assert.equal(didPlaybackJustFinish(false, true), true);
  assert.equal(didPlaybackJustFinish(true, true), false);
  assert.equal(didPlaybackJustFinish(true, false), false);
  assert.equal(didPlaybackJustFinish(false, false), false);
});

test("rapid taps alternate intent without issuing duplicate replace or resume commands", () => {
  const first = nextPlaybackCommand(INITIAL_PLAYBACK_COMMAND_STATE, "result-a");
  assert.equal(first.command, "replace-and-play");

  const second = nextPlaybackCommand(first.state, "result-a");
  assert.equal(second.command, "pause");

  const third = nextPlaybackCommand(second.state, "result-a");
  assert.equal(third.command, "play");

  const switchResult = nextPlaybackCommand(third.state, "result-b");
  assert.equal(switchResult.command, "replace-and-play");

  const immediateSecondTap = nextPlaybackCommand(switchResult.state, "result-b");
  assert.equal(immediateSecondTap.command, "pause");
});

test("an async replace command becomes stale after a newer pause command", () => {
  const load = nextPlaybackCommand(INITIAL_PLAYBACK_COMMAND_STATE, "result-a");
  assert.equal(isCurrentPlaybackCommand(load.state, load.state.revision, "result-a"), true);

  const paused = pausePlaybackCommand(load.state);
  assert.equal(isCurrentPlaybackCommand(paused, load.state.revision, "result-a"), false);
});
