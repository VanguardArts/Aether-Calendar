// Custom entry point: boots Expo Router, then (on Android only) registers the
// headless task that powers the home-screen widgets. The native widget module
// is required lazily so the web / Expo Go bundle never loads it.
import "expo-router/entry";
import { Platform } from "react-native";

if (Platform.OS === "android") {
  const { registerWidgetTaskHandler } = require("react-native-android-widget");
  const { widgetTaskHandler } = require("./widget-task-handler");
  registerWidgetTaskHandler(widgetTaskHandler);
}
