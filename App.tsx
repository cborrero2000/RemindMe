import { StatusBar } from "expo-status-bar";
import * as NavigationBar from "expo-navigation-bar";
import * as SystemUI from "expo-system-ui";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Appearance, AppState, BackHandler, Keyboard, Platform, Pressable, StyleSheet, useColorScheme, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import Animated, { FadeIn, FadeInDown, FadeOut } from "react-native-reanimated";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import native from "./modules/remindme-native";
import { useKeyboardSpace } from "./src/keyboard";
import { alertsAllowed, onAlertAction, setupNotifications } from "./src/notifications";
import { Editor } from "./src/screens/Editor";
import { Home } from "./src/screens/Home";
import { List } from "./src/screens/List";
import { Recovery } from "./src/screens/Recovery";
import { Search } from "./src/screens/Search";
import { Settings } from "./src/screens/Settings";
import { StoreProvider, useStore, type Recovery as RecoveryOptions } from "./src/store";
import { palettes, shape, space, ThemeContext, TOUCH, useTheme } from "./src/theme";
import type { Reminder, View as ListView } from "./src/types";
import { Txt } from "./src/ui";

setupNotifications();

type Route =
  | { name: "home" }
  | { name: "list"; view: ListView }
  | { name: "editor"; initial: Reminder }
  | { name: "search" }
  | { name: "settings" };
type Entry = Route & { key: number };

function Snackbar({ raised }: { raised: boolean }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { snack, hideSnack } = useStore();
  const keyboard = useKeyboardSpace();
  useEffect(() => {
    if (!snack) return;
    const timer = setTimeout(hideSnack, snack.undo ? 5000 : 4000);
    return () => clearTimeout(timer);
  }, [snack, hideSnack]);
  if (!snack) return null;
  return (
    <Animated.View
      key={snack.id}
      entering={FadeInDown.duration(180)}
      exiting={FadeOut.duration(120)}
      accessibilityLiveRegion="polite"
      style={[styles.snack, { backgroundColor: t.inverseSurface, bottom: (keyboard || insets.bottom) + (raised ? (keyboard ? 136 : 84) : space.lg) }]}
    >
      <Txt color={t.inverseOnSurface} style={{ flex: 1, paddingVertical: space.md }}>
        {snack.text}
      </Txt>
      {snack.undo && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Undo"
          onPress={() => {
            snack.undo!();
            hideSnack();
          }}
          style={{ minWidth: 72, height: TOUCH, alignItems: "center", justifyContent: "center" }}
        >
          <Txt v="item" color={t.inversePrimary}>
            Undo
          </Txt>
        </Pressable>
      )}
    </Animated.View>
  );
}

function Navigator() {
  const t = useTheme();
  const { data, toggleReminder, snooze } = useStore();
  const [stack, setStack] = useState<Entry[]>([{ name: "home", key: 0 }]);
  const [alertsOff, setAlertsOff] = useState(false);
  const key = useRef(1);
  const guard = useRef<(() => boolean) | null>(null);
  const top = stack[stack.length - 1];

  const pushedAt = useRef(0);
  const push = useCallback((r: Route) => {
    if (Date.now() - pushedAt.current < 400) return; // a double tap must not open two screens
    pushedAt.current = Date.now();
    Keyboard.dismiss();
    setStack((s) => [...s, { ...r, key: key.current++ }]);
  }, []);
  // Close one particular screen, so a double tap can never close two.
  const close = useCallback((k: number) => {
    Keyboard.dismiss();
    setStack((s) => s.filter((e) => e.key !== k));
  }, []);
  const openEditor = useCallback((initial: Reminder) => push({ name: "editor", initial }), [push]);

  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (guard.current) return guard.current();
      if (top.name === "home") return false;
      close(top.key);
      return true;
    });
    return () => sub.remove();
  }, [top, close]);

  const hasTimed = data.reminders.some((r) => !r.done && r.dueAt);
  useEffect(() => {
    const check = () => alertsAllowed().then((ok) => setAlertsOff(!ok)).catch(() => {});
    check();
    const sub = AppState.addEventListener("change", (s) => s === "active" && check());
    return () => sub.remove();
  }, [data, stack.length]);

  const latest = useRef(data);
  latest.current = data;
  useEffect(
    () =>
      onAlertAction(({ reminderId, action }) => {
        const r = latest.current.reminders.find((x) => x.id === reminderId);
        if (!r) return;
        if (action === "complete") {
          if (!r.done) toggleReminder(r.id);
        } else if (action === "snooze") snooze(r.id);
        else if (!guard.current) openEditor(r); // don't cover an unfinished edit
      }),
    [toggleReminder, snooze, openEditor],
  );

  // A tap on a home screen widget opens its list.
  useEffect(() => {
    const open = () => {
      const id = native?.takeOpen();
      if (!id || guard.current || !latest.current.categories.some((c) => c.id === id)) return;
      setStack((s) => [s[0], { name: "list", view: { kind: "category", id }, key: key.current++ }]);
    };
    open();
    const sub = AppState.addEventListener("change", (s) => s === "active" && open());
    return () => sub.remove();
  }, []);

  const render = (e: Entry) => {
    const back = () => close(e.key);
    switch (e.name) {
      case "home":
        return (
          <Home
            alertsOff={alertsOff && hasTimed}
            openList={(view) => push({ name: "list", view })}
            openEditor={openEditor}
            openSearch={() => push({ name: "search" })}
            openSettings={() => push({ name: "settings" })}
          />
        );
      case "list":
        return <List view={e.view} onBack={back} openEditor={openEditor} backGuard={guard} />;
      case "editor":
        return <Editor initial={e.initial} onClose={back} backGuard={guard} />;
      case "search":
        return <Search onBack={back} openEditor={openEditor} />;
      case "settings":
        return <Settings onBack={back} alertsOff={alertsOff} />;
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: t.background }}>
      {stack.map((e, i) => {
        const covered = i < stack.length - 1;
        return (
          <Animated.View
            key={e.key}
            entering={i ? FadeIn.duration(160) : undefined}
            style={StyleSheet.absoluteFill}
            importantForAccessibility={covered ? "no-hide-descendants" : "auto"}
            accessibilityElementsHidden={covered}
            aria-hidden={covered}
            pointerEvents={covered ? "none" : "auto"}
          >
            {render(e)}
          </Animated.View>
        );
      })}
      <Snackbar raised={top.name !== "settings" && top.name !== "search"} />
    </View>
  );
}

function Themed() {
  const { data } = useStore();
  const pref = data.settings.theme;
  const scheme = useColorScheme();
  const theme = (pref === "system" ? scheme : pref) === "dark" ? palettes.dark : palettes.light;
  useEffect(() => {
    // Makes the phone's own date picker and keyboard follow the app's choice too.
    if (Platform.OS !== "web") Appearance.setColorScheme(pref === "system" ? null : pref);
  }, [pref]);
  useEffect(() => {
    if (Platform.OS === "web") return;
    SystemUI.setBackgroundColorAsync(theme.background).catch(() => {});
    if (Platform.OS === "android") NavigationBar.setStyle(theme.dark ? "dark" : "light");
  }, [theme]);
  return (
    <ThemeContext.Provider value={theme}>
      <StatusBar style={theme.dark ? "light" : "dark"} />
      <Navigator />
    </ThemeContext.Provider>
  );
}

function Loading({ recovery }: { recovery: RecoveryOptions | null }) {
  const theme = useColorScheme() === "dark" ? palettes.dark : palettes.light;
  return (
    <ThemeContext.Provider value={theme}>
      <StatusBar style={theme.dark ? "light" : "dark"} />
      {recovery ? (
        <Recovery {...recovery} />
      ) : (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: theme.background }}>
          <ActivityIndicator color={theme.primary} />
        </View>
      )}
    </ThemeContext.Provider>
  );
}

export default function App() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <StoreProvider fallback={(recovery) => <Loading recovery={recovery} />}>
          <Themed />
        </StoreProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  snack: { position: "absolute", left: space.lg, right: space.lg, maxWidth: 560, minHeight: 52, borderRadius: shape.large, flexDirection: "row", alignItems: "center", paddingLeft: space.lg, paddingRight: space.xs },
});
