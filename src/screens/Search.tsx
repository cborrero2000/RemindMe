import React, { useState } from "react";
import { FlatList, TextInput, View } from "react-native";
import { search } from "../logic";
import { ReminderRow } from "../ReminderRow";
import { useStore } from "../store";
import { shape, space, type, useTheme } from "../theme";
import type { Reminder } from "../types";
import { Empty, IconButton, Screen, useListEnd } from "../ui";

export function Search({ onBack, openEditor }: { onBack: () => void; openEditor: (r: Reminder) => void }) {
  const t = useTheme();
  const end = useListEnd();
  const { data } = useStore();
  const [q, setQ] = useState("");
  const results = search(data, q);
  return (
    <Screen>
      <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: space.sm, paddingVertical: space.sm }}>
        <IconButton icon="chevron-left" size={32} label="Back" onPress={onBack} />
        <View style={{ flex: 1, flexDirection: "row", backgroundColor: t.field, borderRadius: shape.full, marginRight: space.sm }}>
          <TextInput
            accessibilityLabel="Search reminders"
            autoFocus
            value={q}
            onChangeText={setQ}
            placeholder="Search"
            placeholderTextColor={t.onSurfaceVariant}
            selectionColor={t.primary}
            returnKeyType="search"
            style={[type.body, { flex: 1, minHeight: 48, paddingHorizontal: space.xl, color: t.onSurface, outlineStyle: "none" } as object]}
          />
          {!!q && <IconButton icon="close" label="Clear search" size={20} onPress={() => setQ("")} />}
        </View>
      </View>
      <View style={{ flex: 1 }}>
        <FlatList
          data={results}
          keyExtractor={(r) => r.id}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingHorizontal: space.md, paddingBottom: end }}
          renderItem={({ item, index }) => (
            <ReminderRow reminder={item} first={index === 0} last={index === results.length - 1} showCategory onOpen={() => openEditor(item)} />
          )}
          ListEmptyComponent={
            q.trim() ? (
              <Empty icon="magnify-close" title="No matches" text="Try a different word." />
            ) : (
              <Empty icon="magnify" title="Search your reminders" text="Looks in titles, checklists and notes." />
            )
          }
        />
      </View>
    </Screen>
  );
}
