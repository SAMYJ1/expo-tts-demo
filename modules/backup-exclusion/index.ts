import BackupExclusionModule from "./src/BackupExclusionModule";
import type { BackupExclusionResult } from "./src/BackupExclusion.types";

export async function excludeFromBackup(
  uri: string,
): Promise<BackupExclusionResult> {
  if (!BackupExclusionModule) {
    return { available: false, excluded: false };
  }

  return {
    available: true,
    excluded: await BackupExclusionModule.excludeFromBackup(uri),
  };
}
