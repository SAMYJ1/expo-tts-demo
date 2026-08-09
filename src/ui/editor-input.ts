export function isTrailingVoiceShortcut(previousText: string, nextText: string) {
  const startsTrailingLine = previousText.length === 0 || previousText.endsWith("\n");
  return startsTrailingLine && nextText === `${previousText}@`;
}
