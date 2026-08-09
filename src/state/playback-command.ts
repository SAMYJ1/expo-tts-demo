export type PlaybackCommand = "pause" | "play" | "replace-and-play";

export type PlaybackCommandState = {
  activeId: string | null;
  desiredPlaying: boolean;
  revision: number;
};

export const INITIAL_PLAYBACK_COMMAND_STATE: PlaybackCommandState = {
  activeId: null,
  desiredPlaying: false,
  revision: 0,
};

export function nextPlaybackCommand(
  current: PlaybackCommandState,
  id: string,
): { command: PlaybackCommand; state: PlaybackCommandState } {
  const revision = current.revision + 1;
  if (current.activeId !== id) {
    return {
      command: "replace-and-play",
      state: { activeId: id, desiredPlaying: true, revision },
    };
  }

  const desiredPlaying = !current.desiredPlaying;
  return {
    command: desiredPlaying ? "play" : "pause",
    state: { ...current, desiredPlaying, revision },
  };
}

export function pausePlaybackCommand(current: PlaybackCommandState): PlaybackCommandState {
  return { ...current, desiredPlaying: false, revision: current.revision + 1 };
}

export function clearPlaybackCommand(current: PlaybackCommandState): PlaybackCommandState {
  return { activeId: null, desiredPlaying: false, revision: current.revision + 1 };
}

export function isCurrentPlaybackCommand(
  current: PlaybackCommandState,
  revision: number,
  id: string,
) {
  return current.revision === revision && current.activeId === id && current.desiredPlaying;
}

export function didPlaybackJustFinish(
  previousDidJustFinish: boolean,
  currentDidJustFinish: boolean,
) {
  return !previousDidJustFinish && currentDidJustFinish;
}
