import ExpoModulesCore
import Foundation

public class BackupExclusionModule: Module {
  public func definition() -> ModuleDefinition {
    Name("BackupExclusion")

    AsyncFunction("excludeFromBackup") { (uri: String) throws -> Bool in
      guard var url = URL(string: uri), url.isFileURL else { return false }

      var values = URLResourceValues()
      values.isExcludedFromBackup = true
      try url.setResourceValues(values)

      let storedValues = try url.resourceValues(forKeys: [.isExcludedFromBackupKey])
      return storedValues.isExcludedFromBackup == true
    }
  }
}
