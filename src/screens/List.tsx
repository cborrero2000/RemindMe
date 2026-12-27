import React, { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import DraggableFlatList from "react-native-draggable-flatlist";
import { activeIn, categoryOf, doneIn, move, starredFirst } from "../logic";
import { AddPhotoSheet, PhotoStrip } from "../PhotoViews";
import { QuickAdd } from "../QuickAdd";
import { ReminderRow } from "../ReminderRow";
import { CategoryEditor } from "../sheets";
import { useStore } from "../store";
import { space, useTheme } from "../theme";
import type { Category, Reminder, Sort, View as ListView } from "../types";
import { BigTitle, buzz, Card, Empty, Icon, IconButton, Row, Screen, Sheet, TextButton, TopBar, Txt, useListEnd } from "../ui";
import { SMART } from "./Home";

const PAGE = 40; // completed rows shown at a time, so a long history opens quickly
const SORTS: Record<Sort, string> = { custom: "My order (drag to change)", time: "Due time", created: "Newest first", title: "Title, A to Z" };

export function List({ view, onBack, openEditor }: { view: ListView; onBack: () => void; openEditor: (r: Reminder) => void }) {
  const t = useTheme();
  const { data, now, reorderReminders, setSettings, clearCompleted, addCategoryPhotos, removeCategoryPhoto } = useStore();
  const end = useListEnd();
  const [collapsed, setCollapsed] = useState(false);
  const [showDone, setShowDone] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const [clearing, setClearing] = useState(false);
  const [sorting, setSorting] = useState(false);
  const [addingPhoto, setAddingPhoto] = useState(false);
  const [editing, setEditing] = useState<Category | undefined>(undefined);

  // A row dropped among the starred ones (or the reverse) goes back to its own group. The drag library only clears
  // its row positions when the order changes, so show the row where it was dropped for a moment first.
  const [dropped, setDropped] = useState<Reminder[] | null>(null);
  useEffect(() => {
    if (!dropped) return;
    const timer = setTimeout(() => setDropped(null), 120);
    return () => clearTimeout(timer);
  }, [dropped]);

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
        done.slice(0, shown).map((r, i) => (
          <ReminderRow key={r.id} reminder={r} first={i === 0} last={i === Math.min(shown, done.length) - 1} showCategory={showCategory} onOpen={() => openEditor(r)} />
        ))}
      {expanded && done.length > shown && (
        <Card style={{ marginTop: space.md }}>
          <Row icon="chevron-down" iconColor={t.primary} title="Show more" value={`${done.length - shown} more completed`} onPress={() => setShown(shown + PAGE)} />
        </Card>
      )}
    </View>
  );

  return (
    <Screen>
      <TopBar title={title} onBack={onBack} collapsed={collapsed}>
        {isDoneView ? (
          done.length > 0 && <IconButton icon="delete-sweep-outline" label="Delete all completed" onPress={() => setClearing(true)} />
        ) : (
          <IconButton icon="sort" label="Sort" onPress={() => setSorting(true)} />
        )}
        {category && <IconButton icon="image-plus" label="Add photo" onPress={() => setAddingPhoto(true)} />}
        {category && <IconButton icon="pencil-outline" label="Edit category" onPress={() => setEditing(category)} />}
      </TopBar>
      <View style={{ flex: 1 }}>
        <DraggableFlatList
          containerStyle={{ flex: 1 }}
          contentContainerStyle={{ paddingHorizontal: space.md, paddingBottom: isDoneView ? end : space.xxl }}
          data={dropped ?? active}
          keyExtractor={(r) => r.id}
          keyboardShouldPersistTaps="handled"
          activationDistance={8}
          onScrollOffsetChange={(y) => setCollapsed(y > 64)}
          onDragBegin={() => void buzz.medium()}
          onDragEnd={({ data: list, from, to }) => {
            if (from === to) return;
            reorderReminders(list);
            if (starredFirst(list).some((r, i) => r.id !== list[i].id)) setDropped(list);
          }}
          ListHeaderComponent={
            <View>
              <BigTitle title={title} subtitle={isDoneView ? `${done.length} completed` : `${active.length} to do`} />
              {!!category?.photos?.length && (
                <PhotoStrip
                  photos={category.photos}
                  onAdd={() => setAddingPhoto(true)}
                  onRemove={(name) => removeCategoryPhoto(category.id, name)}
                  style={{ paddingHorizontal: space.sm, paddingBottom: space.lg }}
                />
              )}
            </View>
          }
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
      <Sheet title={`Delete all ${done.length} completed?`} visible={clearing} onClose={() => setClearing(false)}>
        <Txt color={t.onSurfaceVariant} style={{ paddingHorizontal: space.xl }}>
          This covers every category. Deleted items are no longer suggested when you type.
        </Txt>
        <View style={{ flexDirection: "row", justifyContent: "space-evenly", paddingTop: space.md }}>
          <TextButton label="Cancel" onPress={() => setClearing(false)} />
          <TextButton
            label="Delete all"
            color={t.error}
            onPress={() => {
              setClearing(false);
              clearCompleted(done.map((r) => r.id));
            }}
          />
        </View>
      </Sheet>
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
      {category && <AddPhotoSheet target={{ categoryId: category.id }} visible={addingPhoto} onClose={() => setAddingPhoto(false)} onAdd={(names) => addCategoryPhotos(category.id, names)} />}
      <CategoryEditor category={editing} onClose={() => setEditing(undefined)} onDeleted={onBack} />
    </Screen>
  );
}
