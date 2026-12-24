import React, { useState } from "react";
import { Linking, Platform, Pressable, StyleSheet, View } from "react-native";
import DraggableFlatList from "react-native-draggable-flatlist";
import { activeIn, move } from "../logic";
import { QuickAdd } from "../QuickAdd";
import { CategoryEditor } from "../sheets";
import { useStore } from "../store";
import { shape, space, useTheme } from "../theme";
import type { Category, Reminder, SmartView, View as ListView } from "../types";
import { BigTitle, buzz, Card, Divider, DragHandle, DragRing, groupStyle, Icon, IconButton, IconName, ripple, Row, Screen, TopBar, Txt } from "../ui";
import type { CategoryColor } from "../theme";

export const SMART: Record<SmartView, { name: string; icon: IconName; color: CategoryColor }> = {
  today: { name: "Today", icon: "calendar-today", color: "blue" },
  scheduled: { name: "Scheduled", icon: "clock-outline", color: "green" },
  important: { name: "Important", icon: "star", color: "orange" },
  noalert: { name: "No alert", icon: "bell-off-outline", color: "purple" },
  all: { name: "All", icon: "tray-full", color: "teal" },
  completed: { name: "Completed", icon: "check-circle-outline", color: "gray" },
};

type Props = {
  alertsOff: boolean;
  openList: (v: ListView) => void;
  openEditor: (draft: Reminder) => void;
  openSearch: () => void;
  openSettings: () => void;
};

export function Home({ alertsOff, openList, openEditor, openSearch, openSettings }: Props) {
  const t = useTheme();
  const { data, now, reorderCategories } = useStore();
  const [collapsed, setCollapsed] = useState(false);
  const [editing, setEditing] = useState<Category | null | undefined>(undefined);
  const count = (id: SmartView) => (id === "completed" ? data.reminders.filter((r) => r.done).length : activeIn(data, { kind: "smart", id }, now).length);
  const today = count("today");

  const header = (
    <View>
      <BigTitle title="Reminders" subtitle={today ? `${today} for today` : "Nothing due today"} />
      {alertsOff && (
        <Card style={{ marginBottom: space.lg, backgroundColor: t.errorContainer }}>
          <Row icon="bell-off-outline" iconColor={t.onErrorContainer} title="Notifications are off" value="Tap to turn them on, so reminders can alert you" onPress={() => Linking.openSettings()} />
        </Card>
      )}
      <View style={styles.tiles}>
        {(Object.keys(SMART) as SmartView[]).map((id) => {
          const s = SMART[id];
          return (
            <View key={id} style={[styles.tile, { backgroundColor: t.surface }]}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${s.name}, ${count(id)}`}
                onPress={() => openList({ kind: "smart", id })}
                android_ripple={ripple(t)}
                style={({ pressed }) => [styles.tileBody, pressed && Platform.OS !== "android" && { backgroundColor: t.surfacePressed }]}
              >
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                  <View style={[styles.tileIcon, { backgroundColor: t.category[s.color] }]}>
                    <Icon name={s.icon} size={20} color={t.onCategory} />
                  </View>
                  <Txt v="title">{count(id)}</Txt>
                </View>
                <Txt v="item">{s.name}</Txt>
              </Pressable>
            </View>
          );
        })}
      </View>
      <Txt v="label" header color={t.onSurfaceVariant} style={{ paddingHorizontal: space.md, paddingTop: space.xl, paddingBottom: space.sm }}>
        My categories
      </Txt>
    </View>
  );

  return (
    <Screen>
      <TopBar title="Reminders" collapsed={collapsed}>
        <IconButton icon="magnify" label="Search" onPress={openSearch} />
        <IconButton icon="cog-outline" label="Settings" onPress={openSettings} />
      </TopBar>
      <View style={{ flex: 1 }}>
        <DraggableFlatList
          containerStyle={{ flex: 1 }}
          contentContainerStyle={{ paddingHorizontal: space.md, paddingBottom: space.xl }}
          data={data.categories}
          keyExtractor={(c) => c.id}
          keyboardShouldPersistTaps="handled"
          activationDistance={8}
          onScrollOffsetChange={(y) => setCollapsed(y > 64)}
          onDragBegin={() => void buzz.medium()}
          onDragEnd={({ data: list, from, to }) => from !== to && reorderCategories(list)}
          ListHeaderComponent={header}
          ListFooterComponent={
            <Card style={{ marginTop: space.md }}>
              <Row icon="plus" iconColor={t.primary} title="Add category" onPress={() => setEditing(null)} />
            </Card>
          }
          renderItem={({ item: c, getIndex, drag, isActive }) => {
            const i = getIndex() ?? 0;
            const n = data.reminders.filter((r) => !r.done && r.categoryId === c.id).length;
            const last = i === data.categories.length - 1;
            return (
              <View style={groupStyle(t, i === 0, last, isActive)}>
                <View style={{ flexDirection: "row", alignItems: "center", paddingRight: space.sm }}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${c.name}, ${n}`}
                    onPress={() => openList({ kind: "category", id: c.id })}
                    onLongPress={drag}
                    delayLongPress={250}
                    android_ripple={ripple(t)}
                    style={styles.category}
                  >
                    <Icon name="folder" color={t.category[c.color]} />
                    <Txt v="item" lines={1} style={{ flex: 1 }}>
                      {c.name}
                    </Txt>
                    {!!c.photos?.length && <Icon name="image-outline" size={18} color={t.onSurfaceVariant} />}
                    <Txt color={t.onSurfaceVariant}>{n}</Txt>
                  </Pressable>
                  {data.categories.length > 1 && <DragHandle drag={drag} label={c.name} onMove={(by) => reorderCategories(move(data.categories, i, i + by))} />}
                </View>
                {!last && !isActive && <Divider />}
                <DragRing active={isActive} />
              </View>
            );
          }}
        />
        <QuickAdd onDetails={openEditor} />
      </View>
      <CategoryEditor category={editing} onClose={() => setEditing(undefined)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  tiles: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: space.sm },
  tile: { width: "49%", borderRadius: shape.card, overflow: "hidden" },
  tileBody: { padding: space.lg, gap: space.sm },
  tileIcon: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  category: { flex: 1, minHeight: 60, flexDirection: "row", alignItems: "center", gap: space.lg, paddingLeft: space.xl, paddingRight: space.sm },
});
