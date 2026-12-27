import React from "react";
import { Linking, Platform, ScrollView } from "react-native";
import appJson from "../../app.json";
import { useStore } from "../store";
import { space, useTheme } from "../theme";
import type { ThemePref } from "../types";
import { BigTitle, Card, Divider, IconName, Row, Screen, TopBar, Txt, useListEnd } from "../ui";

const THEMES: { id: ThemePref; name: string; icon: IconName }[] = [
  { id: "system", name: "Same as phone", icon: "cellphone" },
  { id: "light", name: "Light", icon: "white-balance-sunny" },
  { id: "dark", name: "Dark", icon: "weather-night" },
];

export function Settings({ onBack, alertsOff }: { onBack: () => void; alertsOff: boolean }) {
  const t = useTheme();
  const end = useListEnd();
  const { data, setSettings } = useStore();
  const heading = (s: string) => (
    <Txt v="label" header color={t.onSurfaceVariant} style={{ paddingHorizontal: space.md, paddingTop: space.lg, paddingBottom: space.sm }}>
      {s}
    </Txt>
  );
  return (
    <Screen>
      <TopBar onBack={onBack} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: space.md, paddingBottom: end }}>
        <BigTitle title="Settings" />
        {heading("Appearance")}
        <Card>
          {THEMES.map((x, i) => (
            <React.Fragment key={x.id}>
              {i > 0 && <Divider />}
              <Row icon={x.icon} title={x.name} selected={data.settings.theme === x.id} onPress={() => setSettings({ theme: x.id })} />
            </React.Fragment>
          ))}
        </Card>
        {Platform.OS !== "web" && (
          <>
            {heading("Alerts")}
            <Card>
              <Row
                icon={alertsOff ? "bell-off-outline" : "bell-outline"}
                title="Notifications"
                value={alertsOff ? "Off. Tap to turn on." : "On. Tap to change the sound or how they show."}
                onPress={() => Linking.openSettings()}
              />
            </Card>
          </>
        )}
        {heading("Tips")}
        <Card style={{ padding: space.xl, gap: space.sm }}>
          <Txt>Hold a reminder, or drag its handle, to move it.</Txt>
          <Txt>Swipe left to delete.</Txt>
          <Txt>Swipe right to mark as important.</Txt>
          <Txt>A category moves to the top when you change what is in it.</Txt>
        </Card>
        <Txt v="meta" color={t.onSurfaceVariant} style={{ textAlign: "center", paddingTop: space.xl }}>
          RemindMe v{appJson.expo.version}
        </Txt>
      </ScrollView>
    </Screen>
  );
}
