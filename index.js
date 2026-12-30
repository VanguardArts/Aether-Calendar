// Boots Expo Router and, on Android, the task that draws home-screen widgets.
import "expo-router/entry";
// Defines the background refresh, which can run without any screen.
import "./lib/data/background";
import { Platform } from "react-native";

if (Platform.OS === "android") {
  const { registerWidgetTaskHandler } = require("react-native-android-widget");
  const { widgetTaskHandler } = require("./widget-task-handler");
  registerWidgetTaskHandler(widgetTaskHandler);
}
