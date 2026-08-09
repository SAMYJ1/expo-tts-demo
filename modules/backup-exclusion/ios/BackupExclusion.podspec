Pod::Spec.new do |s|
  s.name           = 'BackupExclusion'
  s.version        = '1.0.0'
  s.summary        = 'Backup exclusion support for local Fish TTS history.'
  s.description    = 'Marks the durable iOS history directory as excluded from device backups.'
  s.author         = 'Fish Audio TTS Demo'
  s.homepage       = 'https://github.com/SAMYJ1/expo-tts-demo'
  s.platforms      = {
    :ios => '16.4',
    :tvos => '16.4'
  }
  s.source         = { git: 'https://github.com/SAMYJ1/expo-tts-demo.git' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  # Swift/Objective-C compatibility
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = "**/*.{h,m,mm,swift,hpp,cpp}"
end
