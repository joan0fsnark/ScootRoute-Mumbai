Pod::Spec.new do |s|
  s.name = 'PlaceSearch'
  s.version = '1.0.0'
  s.summary = 'Address suggestions and contact address selection'
  s.homepage = 'https://expo.dev'
  s.license = 'MIT'
  s.author = 'ScootRoute'
  s.platform = :ios, '15.1'
  s.source = { :git => '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '**/*.swift'
  s.swift_version = '5.9'
end
