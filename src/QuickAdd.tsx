import React, { useEffect, useRef, useState } from "react";
import { Keyboard, Platform, Pressable, ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useKeyboardSpace } from "./keyboard";
import { categoryOf, defaultDue, DEFAULT_CATEGORY, formatDue, makeReminder, reviveReminder, suggestDone, timePresets } from "./logic";
import { askForAlerts } from "./notifications";
import { TimeSheet } from "./sheets";
import { useStore } from "./store";
import { shape, space, type, useTheme } from "./theme";
import type { Reminder, View as ListView } from "./types";
import { buzz, Chip, Icon, IconButton, ripple, Txt } from "./ui";

export function QuickAdd({ view, onDetails }: { view?: ListView; onDetails: (draft: Reminder) => void }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { data, now, saveReminder, restoreReminder, showSnack, hideSnack } = useStore();
  const input = useRef<TextInput>(null);
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [due, setDue] = useState<number | null>(null);
  const [touched, setTouched] = useState(false); // the person chose or removed a time
  const [sheet, setSheet] = useState(false);
  const keyboard = useKeyboardSpace();
  const idle = useRef(true);
  idle.current = !text && !touched && !sheet;
  useEffect(() => {
    // The phone's back gesture hides the keyboard without leaving the text box.
    if (!keyboard && idle.current && Platform.OS !== "web") input.current?.blur();
  }, [keyboard]);

  const at = touched ? due : view ? defaultDue(view, now) : null;
  const draft = () =>
    makeReminder({
      title: text.trim(),
      dueAt: at,
      categoryId: view?.kind === "category" ? view.id : DEFAULT_CATEGORY,
      starred: view?.kind === "smart" && view.id === "important",
    });
  const reset = () => {
    setText("");
    setDue(null);
    setTouched(false);
  };
  const add = async () => {
    if (!text.trim()) return;
    const r = draft();
    saveReminder(r);
    reset();
    buzz.light();
    if (r.dueAt && !(await askForAlerts())) showSnack("Saved, but notifications are off, so it won't alert you");
    else if (r.dueAt && r.dueAt <= Date.now()) showSnack("Saved. That time has already passed, so it won't alert you");
  };
  const suggestions = open ? suggestDone(data, view ?? { kind: "smart", id: "all" }, text, now) : [];
  const restore = async (old: Reminder) => {
    const r = reviveReminder(touched ? { ...old, dueAt: null } : old, Date.now(), at);
    restoreReminder(r);
    reset();
    buzz.light();
    if (r.dueAt && !(await askForAlerts())) showSnack("Restored, but notifications are off, so it won't alert you");
  };
  const choose = (v: number | null) => {
    setDue(v);
    setTouched(true);
  };

  return (
    <View style={{ paddingHorizontal: space.md, paddingTop: space.sm, paddingBottom: keyboard ? space.sm : Math.max(insets.bottom, space.md), backgroundColor: t.background }}>
      {suggestions.length > 0 && (
        // 3 and a half rows tall, so a cut-off row shows there is more to scroll to. The key returns it to the top as you type.
        <ScrollView
          key={text}
          keyboardShouldPersistTaps="always"
          persistentScrollbar
          style={{ flexGrow: 0, maxHeight: 48 * 3.5, backgroundColor: t.dark ? t.surfaceRaised : t.surface, borderRadius: shape.card, marginBottom: space.sm }}
        >
          {suggestions.map((r) => (
            <Pressable
              key={r.id}
              accessibilityRole="button"
              accessibilityLabel={`Restore completed ${r.title}`}
              onPress={() => restore(r)}
              android_ripple={ripple(t)}
              style={{ minHeight: 48, flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: space.lg }}
            >
              <Icon name="restore" size={20} color={t.primary} />
              <Txt lines={1} style={{ flex: 1 }}>
                {r.title}
              </Txt>
              <Txt v="label" color={t.onSurfaceVariant} lines={1} style={{ maxWidth: "40%" }}>
                {view?.kind === "category" ? "Completed" : categoryOf(data, r.categoryId).name}
              </Txt>
            </Pressable>
          ))}
        </ScrollView>
      )}
      {open && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" style={{ flexGrow: 0 }} contentContainerStyle={{ gap: space.sm, paddingBottom: space.sm }}>
          {at ? (
            <Chip icon="clock-outline" label={formatDue(at, now)} selected onPress={() => setSheet(true)} onClear={() => choose(null)} />
          ) : (
            <>
              {timePresets(now).slice(0, 3).map((p) => (
                <Chip key={p.label} label={p.label} onPress={() => choose(p.at)} />
              ))}
              <Chip icon="calendar-month-outline" label="Pick time" onPress={() => setSheet(true)} />
            </>
          )}
          <Chip
            icon="tune-variant"
            label="Details"
            onPress={() => {
              const d = draft();
              reset();
              Keyboard.dismiss();
              setOpen(false);
              onDetails(d);
            }}
          />
        </ScrollView>
      )}
      <View style={{ flexDirection: "row", alignItems: "center", backgroundColor: t.dark ? t.surfaceRaised : t.surface, borderRadius: shape.card + 2, minHeight: 56, paddingRight: space.xs, borderWidth: 1, borderColor: open ? t.primary : t.outlineVariant }}>
        <TextInput
          ref={input}
          accessibilityLabel="Add a reminder"
          value={text}
          onChangeText={(v) => {
            setText(v);
            if (v) hideSnack(); // it would cover the suggestions
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => !text && !touched && !sheet && setOpen(false)}
          onSubmitEditing={add}
          submitBehavior="submit"
          returnKeyType="done"
          placeholder="Add a reminder"
          placeholderTextColor={t.onSurfaceVariant}
          selectionColor={t.primary}
          style={[type.body, { flex: 1, minHeight: 54, paddingHorizontal: space.xl, color: t.onSurface, outlineStyle: "none" } as object]}
        />
        {text.trim() ? (
          <IconButton icon="arrow-up-circle" size={36} color={t.primary} label="Save reminder" onPress={add} />
        ) : (
          <IconButton icon="plus" size={28} color={t.primary} label="New reminder with details" onPress={() => onDetails(draft())} />
        )}
      </View>
      <TimeSheet visible={sheet} value={at} onClose={() => setSheet(false)} onPick={choose} />
    </View>
  );
}
