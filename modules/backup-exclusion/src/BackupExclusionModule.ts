import { NativeModule, requireOptionalNativeModule } from "expo";

declare class BackupExclusionModule extends NativeModule {
  excludeFromBackup(uri: string): Promise<boolean>;
}

export default requireOptionalNativeModule<BackupExclusionModule>("BackupExclusion");
