import React, { useState } from "react";
import { ActivityIndicator, ScrollView, View } from "react-native";
import { pickBackup, restorePhotos } from "../backup";
import { emptyData, formatDue } from "../logic";
import type { Recovery as Options } from "../store";
import { space, useTheme } from "../theme";
import type { Data } from "../types";
import { BigTitle, Card, Divider, Row, Screen, Txt } from "../ui";

export const countText = (d: Data) => {
  const done = d.reminders.filter((r) => r.done).length;
  return `${d.reminders.length - done} to do, ${done} completed`;
};

/** Shown instead of the app when the saved lists cannot be read. */
export function Recovery({ copies, use, retry }: Options) {
  const t = useTheme();
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const fromFile = async () => {
    setProblem("");
    setBusy(true);
    try {
      const b = await pickBackup();
      if (b) {
        await restorePhotos(b);
        return use(b.data);
      }
    } catch (e) {
      console.warn(e);
      setProblem("That file is not a RemindMe backup, or it is damaged.");
    }
    setBusy(false);
  };
  return (
    <Screen>
      <ScrollView contentContainerStyle={{ paddingHorizontal: space.md, paddingBottom: space.xxxl }}>
        <BigTitle title="Your lists could not be opened" />
        <Txt style={{ paddingHorizontal: space.md, paddingBottom: space.xl }}>
          The saved lists look damaged. Nothing was deleted. Choose how to get them back.
        </Txt>
        <Card>
          {copies.map((c) => (
            <React.Fragment key={c.savedAt}>
              <Row icon="history" iconColor={t.primary} title={`Use the copy from ${formatDue(c.savedAt, Date.now())}`} value={countText(c.data)} onPress={() => use(c.data)} />
              <Divider />
            </React.Fragment>
          ))}
          <Row icon="file-restore-outline" iconColor={t.primary} title="Restore a backup file" value="One you saved from Settings" onPress={fromFile} />
          <Divider />
          <Row icon="refresh" title="Try again" onPress={retry} />
          <Divider />
          <Row
            icon="tray-remove"
            title={confirm ? "Tap again to start with empty lists" : "Start with empty lists"}
            danger
            onPress={() => (confirm ? use(emptyData()) : setConfirm(true))}
          />
        </Card>
        {busy && <ActivityIndicator color={t.primary} style={{ paddingTop: space.xl }} />}
        {!!problem && (
          <View style={{ padding: space.md }}>
            <Txt color={t.error}>{problem}</Txt>
          </View>
        )}
      </ScrollView>
    </Screen>
  );
}
