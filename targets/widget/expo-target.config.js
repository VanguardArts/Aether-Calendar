/** @type {import('@bacons/apple-targets').Config} */
module.exports = {
  type: "widget",
  name: "AetherWidgets",
  displayName: "Aether Calendar",
  icon: "../../assets/images/icon.png",
  deploymentTarget: "17.0",
  frameworks: ["SwiftUI", "WidgetKit", "EventKit"],
  colors: { $accent: "#8B7CF6", $widgetBackground: { light: "#FFFFFF", dark: "#0A0C16" } },
  entitlements: { "com.apple.security.application-groups": ["group.com.aethercalendar.app"] },
};
