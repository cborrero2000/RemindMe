import React, { useEffect, useRef, useState } from "react";
import { Keyboard, Pressable, TextInput, TextInputProps, View } from "react-native";
import DraggableFlatList from "react-native-draggable-flatlist";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useKeyboardSpace } from "../keyboard";
import { applyEdit, categoryOf, formatDue, move, newId, REPEAT_LABEL } from "../logic";
import { askForAlerts, dismissAlerts } from "../notifications";
import { AddPhotoSheet, PhotoStrip } from "../PhotoViews";
import { CategoryPicker, RepeatSheet, TimeSheet } from "../sheets";
import { useStore } from "../store";
import { space, type, useTheme } from "../theme";
import type { CheckItem, Reminder } from "../types";
import { buzz, Card, Checkbox, Divider, DragHandle, DragRing, groupStyle, Icon, IconButton, Row, Screen, Sheet, TextButton, TopBar, Txt } from "../ui";

/** Focuses itself a moment after it appears. Plain autoFocus loses the keyboard when moving on from another box. */
function ItemInput({ takeFocus, ...props }: TextInputProps & { takeFocus: boolean }) {
  const ref = useRef<TextInput>(null);
  useEffect(() => {
    if (!takeFocus) return;
    const timer = setTimeout(() => ref.current?.focus(), 80);
    return () => clearTimeout(timer);
  }, [takeFocus]);
  return <TextInput ref={ref} {...props} />;
}

type Props = { initial: Reminder; onClose: () => void; backGuard: React.MutableRefObject<(() => boolean) | null> };

export function Editor({ initial, onClose, backGuard }: Props) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { data, now, saveReminder, deleteReminder, showSnack } = useStore();
  const exists = data.reminders.some((r) => r.id === initial.id);
  const [r, setR] = useState(initial);
  const [sheet, setSheet] = useState<"time" | "repeat" | "category" | "photo" | "leave" | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const keyboard = useKeyboardSpace();
  const patch = (p: Partial<Reminder>) => setR((x) => ({ ...x, ...p }));
  const setList = (fn: (l: CheckItem[]) => CheckItem[]) => setR((x) => ({ ...x, checklist: fn(x.checklist) }));

  const dirty = JSON.stringify(r) !== JSON.stringify(initial);
  const filled = !!(r.title.trim() || r.notes.trim() || r.checklist.some((c) => c.title.trim()) || r.photos?.length);
  const cat = categoryOf(data, r.categoryId);

  const save = async () => {
    if (!filled) return;
    const checklist = r.checklist.map((c) => ({ ...c, title: c.title.trim() })).filter((c) => c.title);
    const moved = r.dueAt !== initial.dueAt || r.repeat !== initial.repeat;
    const latest = data.reminders.find((x) => x.id === r.id);
    const saved = applyEdit(initial, { ...r, title: r.title.trim(), notes: r.notes.trim(), checklist }, latest, Date.now());
    saveReminder(saved);
    if (moved) dismissAlerts(r.id);
    Keyboard.dismiss();
    onClose();
    if (saved.done) return;
    if (initial.done && moved) showSnack("Saved, and back on your list");
    if (r.dueAt && !(await askForAlerts())) showSnack("Saved, but notifications are off, so it won't alert you");
    else if (saved.dueAt && saved.dueAt <= Date.now() && moved) showSnack("Saved. That time has already passed, so it won't alert you");
  };
  const leave = () => {
    if (dirty && filled) {
      Keyboard.dismiss();
      setSheet("leave");
    } else onClose();
  };
  const leaveRef = useRef(leave);
  leaveRef.current = leave;
  useEffect(() => {
    backGuard.current = () => {
      leaveRef.current();
      return true;
    };
    return () => {
      backGuard.current = null;
    };
  }, [backGuard]);

  const addItem = (after?: number) => {
    const item = { id: newId(), title: "", done: false };
    setFocusId(item.id);
    setList((l) => (after === undefined ? [...l, item] : [...l.slice(0, after + 1), item, ...l.slice(after + 1)]));
  };

  const inputStyle = [type.body, { color: t.onSurface, outlineStyle: "none" } as object];
  const n = r.checklist.length;

  return (
    <Screen>
      <TopBar title={exists ? "Edit reminder" : "New reminder"} collapsed onBack={leave}>
        <IconButton
          icon={r.starred ? "star" : "star-outline"}
          color={r.starred ? t.star : t.onSurface}
          selected={r.starred}
          label="Important"
          onPress={() => {
            buzz.light();
            patch({ starred: !r.starred });
          }}
        />
        {exists && (
          <IconButton
            icon="trash-can-outline"
            label="Delete reminder"
            onPress={() => {
              onClose();
              deleteReminder(r.id);
            }}
          />
        )}
      </TopBar>
      <View style={{ flex: 1 }}>
        <DraggableFlatList
          containerStyle={{ flex: 1 }}
          contentContainerStyle={{ paddingHorizontal: space.md, paddingBottom: space.xl }}
          data={r.checklist}
          keyExtractor={(c) => c.id}
          keyboardShouldPersistTaps="handled"
          activationDistance={8}
          onDragBegin={() => void buzz.medium()}
          onDragEnd={({ data: list }) => patch({ checklist: list })}
          ListHeaderComponent={
            <View style={groupStyle(t, true, false)}>
              <TextInput
                accessibilityLabel="Title"
                autoFocus={!exists && !initial.title}
                multiline
                submitBehavior="blurAndSubmit"
                returnKeyType="done"
                value={r.title}
                onChangeText={(title) => patch({ title: title.replace(/\n/g, " ") })}
                placeholder="Title"
                placeholderTextColor={t.onSurfaceVariant}
                selectionColor={t.primary}
                style={[type.title, { color: t.onSurface, paddingHorizontal: space.xl, paddingVertical: space.xl, outlineStyle: "none" } as object]}
              />
              <Divider inset={space.xl} />
            </View>
          }
          renderItem={({ item: c, getIndex, drag, isActive }) => {
            const i = getIndex() ?? 0;
            return (
              <View style={[groupStyle(t, false, false, isActive), { flexDirection: "row", alignItems: "center", paddingHorizontal: space.sm }]}>
                <Checkbox
                  small
                  checked={c.done}
                  label={`Tick ${c.title || "item"}`}
                  onPress={() => setList((l) => l.map((x) => (x.id === c.id ? { ...x, done: !x.done } : x)))}
                />
                <ItemInput
                  accessibilityLabel={`Checklist item ${i + 1}`}
                  takeFocus={focusId === c.id}
                  value={c.title}
                  onChangeText={(title) => setList((l) => l.map((x) => (x.id === c.id ? { ...x, title } : x)))}
                  onSubmitEditing={() => c.title.trim() && addItem(i)}
                  submitBehavior="submit"
                  returnKeyType="next"
                  placeholder="List item"
                  placeholderTextColor={t.onSurfaceVariant}
                  selectionColor={t.primary}
                  style={[inputStyle, { flex: 1, minHeight: 52 }, c.done && { textDecorationLine: "line-through", color: t.onSurfaceVariant }]}
                />
                <IconButton icon="close" size={20} color={t.onSurfaceVariant} label={`Remove ${c.title || "item"}`} onPress={() => setList((l) => l.filter((x) => x.id !== c.id))} />
                {n > 1 && <DragHandle drag={drag} label={c.title || "item"} onMove={(by) => setList((l) => move(l, i, i + by))} />}
                <DragRing active={isActive} />
              </View>
            );
          }}
          ListFooterComponent={
            <View style={{ gap: space.md }}>
              <View style={groupStyle(t, false, true)}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Add list item"
                  onPress={() => addItem()}
                  style={{ minHeight: 56, flexDirection: "row", alignItems: "center", paddingHorizontal: space.xl, gap: space.md }}
                >
                  <Icon name="plus" size={22} color={t.primary} />
                  <Txt color={t.primary}>{n ? "Add item" : "Add a checklist"}</Txt>
                </Pressable>
              </View>
              <Card>
                <Row icon="clock-outline" iconColor={r.dueAt ? t.primary : undefined} title={r.dueAt ? formatDue(r.dueAt, now) : "Set a time"} value={r.dueAt && r.dueAt < now && !r.done ? "Overdue" : undefined} onPress={() => { Keyboard.dismiss(); setSheet("time"); }} />
                {!!r.dueAt && (
                  <>
                    <Divider />
                    <Row icon="repeat" iconColor={r.repeat !== "none" ? t.primary : undefined} title={REPEAT_LABEL[r.repeat]} onPress={() => { Keyboard.dismiss(); setSheet("repeat"); }} />
                  </>
                )}
              </Card>
              <Card>
                <Row icon="folder" iconColor={t.category[cat.color]} title={cat.name} value="Category" onPress={() => { Keyboard.dismiss(); setSheet("category"); }} />
              </Card>
              <Card>
                {r.photos?.length ? (
                  <PhotoStrip
                    photos={r.photos}
                    onAdd={() => setSheet("photo")}
                    onRemove={(name) => setR((x) => ({ ...x, photos: x.photos?.filter((p) => p !== name) }))}
                    style={{ padding: space.lg }}
                  />
                ) : (
                  <Row icon="image-plus" title="Add photo" onPress={() => { Keyboard.dismiss(); setSheet("photo"); }} />
                )}
              </Card>
              <Card>
                <TextInput
                  accessibilityLabel="Notes"
                  multiline
                  value={r.notes}
                  onChangeText={(notes) => patch({ notes })}
                  placeholder="Notes"
                  placeholderTextColor={t.onSurfaceVariant}
                  selectionColor={t.primary}
                  style={[inputStyle, { minHeight: 112, paddingHorizontal: space.xl, paddingVertical: space.lg, textAlignVertical: "top" }]}
                />
              </Card>
            </View>
          }
        />
        <View style={{ flexDirection: "row", gap: space.md, paddingHorizontal: space.xl, paddingTop: space.sm, paddingBottom: keyboard ? space.sm : Math.max(insets.bottom, space.md) }}>
          <TextButton label="Cancel" style={{ flex: 1 }} onPress={leave} />
          <TextButton label="Save" filled style={{ flex: 1 }} disabled={!filled} onPress={save} />
        </View>
      </View>
      <TimeSheet
        visible={sheet === "time"}
        value={r.dueAt}
        onClose={() => setSheet(null)}
        onPick={(at) => patch({ dueAt: at, anchorAt: at, ...(at ? {} : { repeat: "none" }) })}
      />
      <RepeatSheet visible={sheet === "repeat"} value={r.repeat} onClose={() => setSheet(null)} onPick={(repeat) => patch({ repeat, anchorAt: r.dueAt })} />
      <CategoryPicker visible={sheet === "category"} value={r.categoryId} onClose={() => setSheet(null)} onPick={(categoryId) => patch({ categoryId })} />
      <AddPhotoSheet target={{ draft: r }} visible={sheet === "photo"} onClose={() => setSheet(null)} onAdd={(names) => setR((x) => ({ ...x, photos: [...(x.photos ?? []), ...names] }))} />
      <Sheet title="Save your changes?" visible={sheet === "leave"} onClose={() => setSheet(null)}>
        <View style={{ flexDirection: "row", justifyContent: "space-evenly", paddingTop: space.md }}>
          <TextButton label="Keep editing" onPress={() => setSheet(null)} />
          <TextButton label="Discard" color={t.error} onPress={onClose} />
          <TextButton label="Save" color={t.primary} onPress={save} />
        </View>
      </Sheet>
    </Screen>
  );
}
