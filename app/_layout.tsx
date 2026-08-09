import { Stack } from "expo-router";
import { GestureHandlerRootView } from "react-native-gesture-handler";

import { AppProvider } from "@/state/app-context";

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <AppProvider>
        <Stack screenOptions={{ animation: "default", headerShown: false }} />
      </AppProvider>
    </GestureHandlerRootView>
  );
}
