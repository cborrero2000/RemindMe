import React, { useState } from "react";
import { Pressable, View } from "react-native";
import DraggableFlatList from "react-native-draggable-flatlist";
import { activeIn, categoryOf, doneIn, move } from "../logic";
import { QuickAdd } from "../QuickAdd";
import { ReminderRow } from "../ReminderRow";
import { CategoryEditor } from "../sheets";
import { useStore } from "../store";
import { space, useTheme } from "../theme";
import type { Category, Reminder, Sort, View as ListView } from "../types";
import { BigTitle, buzz, Empty, Icon, IconButton, Row, Screen, Sheet, TopBar, Txt } from "../ui";
import { SMART } from "./Home";

const SORTS: Record<Sort, string> = { custom: "My order (drag to change)", time: "Due time", created: "Newest first", title: "Title, A to Z" };

export function List({ view, onBack, openEditor }: { view: ListView; onBack: () => void; openEditor: (r: Reminder) => void }) {
  const t = useTheme();
  const { data, now, reorderReminders, setSettings, clearCompleted } = useStore();
  const [collapsed, setCollapsed] = useState(false);
  const [showDone, setShowDone] = useState(false);
  const [sorting, setSorting] = useState(false);
  const [editing, setEditing] = useState<Category | undefined>(undefined);

  const isDoneView = view.kind === "smart" && view.id === "completed";
  const category = view.kind === "category" ? categoryOf(data, view.id) : null;
  const title = category ? category.name : SMART[(view as { id: keyof typeof SMART }).id].name;
  const active = activeIn(data, view, now);
  const done = doneIn(data, view, now);
  const expanded = isDoneView || showDone;
  const showCategory = view.kind === "smart";

  const footer = (
    <View>
      {!isDoneView && done.length > 0 && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Completed, ${done.length}`}
          accessibilityState={{ expanded }}
          onPress={() => setShowDone(!showDone)}
          style={{ minHeight: 56, flexDirection: "row", alignItems: "center", gap: space.xs, paddingHorizontal: space.md, marginTop: space.sm }}
        >
          <Txt v="label" color={t.onSurfaceVariant}>
            Completed ({done.length})
          </Txt>
          <Icon name={expanded ? "chevron-up" : "chevron-down"} size={20} color={t.onSurfaceVariant} />
        </Pressable>
      )}
      {expanded &&
        done.map((r, i) => <ReminderRow key={r.id} reminder={r} first={i === 0} last={i === done.length - 1} showCategory={showCategory} onOpen={() => openEditor(r)} />)}
    </View>
  );

  return (
    <Screen>
      <TopBar title={title} onBack={onBack} collapsed={collapsed}>
        {isDoneView ? (
          done.length > 0 && <IconButton icon="delete-sweep-outline" label="Delete all completed" onPress={() => clearCompleted(done.map((r) => r.id))} />
        ) : (
          <IconButton icon="sort" label="Sort" onPress={() => setSorting(true)} />
        )}
        {category && <IconButton icon="pencil-outline" label="Edit category" onPress={() => setEditing(category)} />}
      </TopBar>
      <View style={{ flex: 1 }}>
        <DraggableFlatList
          containerStyle={{ flex: 1 }}
          contentContainerStyle={{ paddingHorizontal: space.md, paddingBottom: space.xxl }}
          data={active}
          keyExtractor={(r) => r.id}
          keyboardShouldPersistTaps="handled"
          activationDistance={8}
          onScrollOffsetChange={(y) => setCollapsed(y > 64)}
          onDragBegin={() => void buzz.medium()}
          onDragEnd={({ data: list, from, to }) => {
            if (from !== to) reorderReminders(list);
          }}
          ListHeaderComponent={<BigTitle title={title} subtitle={isDoneView ? `${done.length} completed` : `${active.length} to do`} />}
          ListEmptyComponent={
            isDoneView ? (
              done.length ? null : (
                <Empty icon="check-circle-outline" title="Nothing completed yet" text="Reminders you tick off show up here." />
              )
            ) : (
              <Empty
                icon={done.length ? "party-popper" : "bell-outline"}
                title={done.length ? "All done" : "No reminders"}
                text="Type below to add one."
              />
            )
          }
          ListFooterComponent={footer}
          renderItem={({ item, getIndex, drag, isActive }) => {
            const i = getIndex() ?? 0;
            return (
              <ReminderRow
                reminder={item}
                first={i === 0}
                last={i === active.length - 1}
                showCategory={showCategory}
                onOpen={() => openEditor(item)}
                drag={active.length > 1 ? drag : undefined}
                active={isActive}
                onMove={(by) => reorderReminders(move(active, i, i + by))}
              />
            );
          }}
        />
        {!isDoneView && <QuickAdd view={view} onDetails={openEditor} />}
      </View>
      <Sheet title="Sort by" visible={sorting} onClose={() => setSorting(false)}>
        {(Object.keys(SORTS) as Sort[]).map((s) => (
          <Row
            key={s}
            title={SORTS[s]}
            selected={data.settings.sort === s}
            onPress={() => {
              setSettings({ sort: s });
              setSorting(false);
            }}
          />
        ))}
      </Sheet>
      <CategoryEditor category={editing} onClose={() => setEditing(undefined)} onDeleted={onBack} />
    </Screen>
  );
}
