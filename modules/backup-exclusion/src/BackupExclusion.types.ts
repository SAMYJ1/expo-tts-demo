// Define your exported module types here.
export type BackupExclusionResult =
  | { available: true; excluded: boolean }
  | { available: false; excluded: false };
