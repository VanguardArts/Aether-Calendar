Pod::Spec.new do |s|
  s.name           = 'AetherNative'
  s.version        = '1.0.1'
  s.summary        = 'Calendar and reminder access for Aether Calendar'
  s.author         = 'Vanguard Arts SRL'
  s.homepage       = 'https://vanguardarts.vip/'
  s.license        = 'GPL-3.0-or-later'
  s.platforms      = { :ios => '15.1' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.frameworks     = 'EventKit', 'UserNotifications', 'WidgetKit'
  s.source_files   = '**/*.swift'
end
