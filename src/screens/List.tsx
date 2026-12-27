import React, { useEffect, useState } from "react";
import { Pressable, Share, View } from "react-native";
import DraggableFlatList from "react-native-draggable-flatlist";
import native from "../../modules/remindme-native";
import { activeIn, categoryOf, doneIn, listText, move, starredFirst } from "../logic";
import { AddPhotoSheet, PhotoStrip } from "../PhotoViews";
import { QuickAdd } from "../QuickAdd";
import { ReminderRow } from "../ReminderRow";
import { CategoryEditor, CategoryPicker } from "../sheets";
import { useStore } from "../store";
import { space, useTheme } from "../theme";
import type { Category, Reminder, Sort, View as ListView } from "../types";
import { BigTitle, buzz, Card, Empty, Icon, IconButton, Row, Screen, Sheet, TextButton, TopBar, Txt, useListEnd } from "../ui";
import { SMART } from "./Home";

const PAGE = 40; // completed rows shown at a time, so a long history opens quickly
const SORTS: Record<Sort, string> = { custom: "My order (drag to change)", time: "Due time", created: "Newest first", title: "Title, A to Z" };

type Props = {
  view: ListView;
  onBack: () => void;
  openEditor: (r: Reminder) => void;
  /** Takes over the Back button while items are being chosen. */
  backGuard: React.RefObject<(() => boolean) | null>;
};

export function List({ view, onBack, openEditor, backGuard }: Props) {
  const t = useTheme();
  const { data, now, reorderReminders, setSettings, clearCompleted, completeMany, moveMany, deleteMany, showSnack, addCategoryPhotos, removeCategoryPhoto } = useStore();
  const end = useListEnd();
  const [collapsed, setCollapsed] = useState(false);
  const [showDone, setShowDone] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const [clearing, setClearing] = useState(false);
  const [sorting, setSorting] = useState(false);
  const [addingPhoto, setAddingPhoto] = useState(false);
  const [editing, setEditing] = useState<Category | undefined>(undefined);

  const [menu, setMenu] = useState(false);
  const [moving, setMoving] = useState(false);
  const [chosen, setChosen] = useState<Set<string> | null>(null); // null = not choosing
  const choosing = chosen !== null;
  useEffect(() => {
    if (!choosing) return;
    backGuard.current = () => {
      setChosen(null);
      return true;
    };
    return () => {
      backGuard.current = null;
    };
  }, [choosing, backGuard]);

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

  const visibleDone = expanded ? done.slice(0, shown) : [];
  // Something may have been deleted elsewhere (by an alert, for example) since it was chosen.
  const picked = chosen ? [...active, ...done].filter((r) => chosen.has(r.id)) : [];
  const all = [...active, ...visibleDone];
  const select = (r: Reminder) =>
    chosen
      ? {
          on: chosen.has(r.id),
          toggle: () => {
            const next = new Set(chosen);
            if (!next.delete(r.id)) next.add(r.id);
            setChosen(next);
          },
        }
      : undefined;
  const act = (fn: (ids: string[]) => void) => () => {
    fn(picked.map((r) => r.id));
    setChosen(null);
  };
  const allDone = picked.length > 0 && picked.every((r) => r.done);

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
        visibleDone.map((r, i) => (
          <ReminderRow key={r.id} reminder={r} select={select(r)} first={i === 0} last={i === visibleDone.length - 1} showCategory={showCategory} onOpen={() => openEditor(r)} />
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
      {chosen ? (
        <TopBar title={picked.length ? `${picked.length} chosen` : "Choose items"} onBack={() => setChosen(null)} collapsed>
          <TextButton
            label={picked.length >= all.length ? "None" : "All"}
            color={t.primary}
            onPress={() => setChosen(new Set(picked.length >= all.length ? [] : all.map((r) => r.id)))}
          />
        </TopBar>
      ) : (
        <TopBar title={title} onBack={onBack} collapsed={collapsed}>
          {isDoneView ? (
            done.length > 0 && <IconButton icon="delete-sweep-outline" label="Delete all completed" onPress={() => setClearing(true)} />
          ) : (
            <IconButton icon="sort" label="Sort" onPress={() => setSorting(true)} />
          )}
          {category && <IconButton icon="image-plus" label="Add photo" onPress={() => setAddingPhoto(true)} />}
          {category && <IconButton icon="pencil-outline" label="Edit category" onPress={() => setEditing(category)} />}
          {(active.length > 0 || done.length > 0 || category) && <IconButton icon="dots-vertical" label="More" onPress={() => setMenu(true)} />}
        </TopBar>
      )}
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
                select={select(item)}
                drag={active.length > 1 && !chosen ? drag : undefined}
                active={isActive}
                onMove={(by) => reorderReminders(move(active, i, i + by))}
              />
            );
          }}
        />
        {!isDoneView && !chosen && <QuickAdd view={view} onDetails={openEditor} />}
        {chosen && (
          <View style={{ flexDirection: "row", justifyContent: "space-evenly", paddingTop: space.sm, paddingBottom: Math.max(end - space.xxl, space.md), backgroundColor: t.background }}>
            <TextButton label={allDone ? "Not done" : "Complete"} color={t.primary} disabled={!picked.length} onPress={act((ids) => completeMany(ids, !allDone))} />
            <TextButton label="Move" color={t.primary} disabled={!picked.length} onPress={() => setMoving(true)} />
            <TextButton label="Delete" color={t.error} disabled={!picked.length} onPress={act(deleteMany)} />
          </View>
        )}
      </View>
      <Sheet title={title} visible={menu} onClose={() => setMenu(false)}>
        {all.length > 0 && (
          <Row
            icon="checkbox-multiple-marked-outline"
            title="Choose several items"
            value="Complete, move or delete them together"
            onPress={() => {
              setMenu(false);
              setChosen(new Set());
            }}
          />
        )}
        {active.length > 0 && (
          <Row
            icon="share-variant-outline"
            title="Send this list"
            value={`${active.length} to do, as a message`}
            onPress={() => {
              setMenu(false);
              Share.share({ message: listText(title, active) }).catch((e) => {
                console.warn(e);
                showSnack("Could not open the share menu");
              });
            }}
          />
        )}
        {category && native?.canPin() && (
          <Row
            icon="widgets-outline"
            title="Add to home screen"
            value="A widget where you can tick items"
            onPress={() => {
              setMenu(false);
              native?.pin(category.id);
            }}
          />
        )}
      </Sheet>
      <CategoryPicker visible={moving} value={category?.id ?? ""} onClose={() => setMoving(false)} onPick={(id) => act((ids) => moveMany(ids, id))()} />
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
