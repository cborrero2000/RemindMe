import React, { useState } from "react";
import { Linking, Platform, ScrollView, View } from "react-native";
import appJson from "../../app.json";
import { pickBackup, restorePhotos, saveBackup } from "../backup";
import { formatDue, type Backup } from "../logic";
import { useStore } from "../store";
import { space, useTheme } from "../theme";
import type { ThemePref } from "../types";
import { BigTitle, Card, Divider, IconName, Row, Screen, Sheet, TextButton, TopBar, Txt, useListEnd } from "../ui";
import { countText } from "./Recovery";

const THEMES: { id: ThemePref; name: string; icon: IconName }[] = [
  { id: "system", name: "Same as phone", icon: "cellphone" },
  { id: "light", name: "Light", icon: "white-balance-sunny" },
  { id: "dark", name: "Dark", icon: "weather-night" },
];

export function Settings({ onBack, alertsOff }: { onBack: () => void; alertsOff: boolean }) {
  const t = useTheme();
  const end = useListEnd();
  const { data, now, setSettings, replaceAll, showSnack } = useStore();
  const [busy, setBusy] = useState(false);
  const [found, setFound] = useState<Backup | null>(null);
  const run = async (work: () => Promise<void>, problem: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await work();
    } catch (e) {
      console.warn(e);
      showSnack(problem);
    }
    setBusy(false);
  };
  const save = () =>
    run(async () => {
      if (!(await saveBackup(data))) return;
      setSettings({ lastBackup: Date.now() });
      showSnack("Backup saved");
    }, "The backup could not be saved. Try another place.");
  const pick = () => run(async () => setFound(await pickBackup()), "That file is not a RemindMe backup, or it is damaged.");
  const restore = (b: Backup) =>
    run(async () => {
      setFound(null);
      await restorePhotos(b);
      replaceAll({ ...b.data, settings: { ...b.data.settings, lastBackup: b.savedAt } });
    }, "The backup could not be restored. Your lists were not changed.");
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
        {heading("Backup")}
        <Card>
          <Row
            icon="content-save-outline"
            title="Save a backup"
            value={busy ? "Working..." : data.settings.lastBackup ? `Lists and photos in one file. Last saved: ${formatDue(data.settings.lastBackup, now)}` : "Lists and photos in one file. Not saved yet."}
            onPress={save}
          />
          <Divider />
          <Row icon="file-restore-outline" title="Restore a backup" value="Choose a file you saved before" onPress={pick} />
        </Card>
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
      <Sheet title="Restore this backup?" visible={!!found} onClose={() => setFound(null)}>
        {found && (
          <View style={{ paddingHorizontal: space.xl, gap: space.md }}>
            <Txt>
              Saved {formatDue(found.savedAt, now)}: {countText(found.data)}.
            </Txt>
            <Txt color={t.onSurfaceVariant}>It replaces the lists you have now: {countText(data)}.</Txt>
          </View>
        )}
        <View style={{ flexDirection: "row", justifyContent: "space-evenly", paddingTop: space.md }}>
          <TextButton label="Cancel" onPress={() => setFound(null)} />
          <TextButton label="Restore" color={t.primary} onPress={() => found && restore(found)} />
        </View>
      </Sheet>
    </Screen>
  );
}
