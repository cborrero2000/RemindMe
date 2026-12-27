import React, { useEffect, useRef, useState } from "react";
import { Image, Platform, Pressable, StyleSheet, View } from "react-native";
import Swipeable, { SwipeableMethods } from "react-native-gesture-handler/ReanimatedSwipeable";
import { categoryOf, formatDue, rowTitle } from "./logic";
import { photoUri } from "./photos";
import { useStore } from "./store";
import { shape, space, useTheme } from "./theme";
import type { Reminder } from "./types";
import { buzz, Checkbox, Divider, DragHandle, DragRing, groupStyle, Icon, IconButton, IconName, ripple, Txt } from "./ui";

type Props = {
  reminder: Reminder;
  first: boolean;
  last: boolean;
  showCategory: boolean;
  onOpen: () => void;
  drag?: () => void;
  active?: boolean;
  onMove?: (by: -1 | 1) => void;
  /** Set while several items are being chosen: a tap chooses instead of opening. */
  select?: { on: boolean; toggle: () => void };
};

export function ReminderRow({ reminder: r, first, last, showCategory, onOpen, drag, active, onMove, select }: Props) {
  const t = useTheme();
  const { data, now, toggleReminder, deleteReminder, saveReminder } = useStore();
  const [ticking, setTicking] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const swipe = useRef<SwipeableMethods>(null);
  useEffect(() => setTicking(false), [r.done, r.dueAt]);

  // Show the tick for a moment before the row moves away; a second tap cancels it.
  const toggle = () => {
    if (r.done) return toggleReminder(r.id);
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
      return setTicking(false);
    }
    setTicking(true);
    timer.current = setTimeout(() => {
      timer.current = null;
      setTicking(false);
      toggleReminder(r.id);
    }, 450);
  };

  const checked = r.done || ticking;
  const overdue = !r.done && !!r.dueAt && r.dueAt < now;
  const cat = categoryOf(data, r.categoryId);
  const doneChecks = r.checklist.filter((c) => c.done).length;
  const meta: { icon: IconName; text: string; color?: string }[] = [];
  if (r.dueAt) meta.push({ icon: overdue ? "alert-circle-outline" : "clock-outline", text: formatDue(r.dueAt, now), color: overdue ? t.error : undefined });
  if (r.repeat !== "none") meta.push({ icon: "repeat", text: { daily: "Daily", weekly: "Weekly", monthly: "Monthly", yearly: "Yearly" }[r.repeat] });
  if (r.checklist.length) meta.push({ icon: "format-list-checks", text: `${doneChecks}/${r.checklist.length}` });
  if (showCategory) meta.push({ icon: "folder", text: cat.name, color: t.category[cat.color] });
  const title = rowTitle(r);
  const spoken = [title, r.starred && "important", overdue && "overdue", r.photos?.length && "has a photo", ...meta.map((m) => m.text)].filter(Boolean).join(", ");

  const action = (side: "left" | "right") => () => (
    <View
      style={[
        styles.action,
        side === "right"
          ? { backgroundColor: t.errorContainer, alignItems: "flex-end" }
          : { backgroundColor: t.primaryContainer, alignItems: "flex-start" },
      ]}
    >
      <Icon
        name={side === "right" ? "trash-can-outline" : r.starred ? "star-off-outline" : "star"}
        color={side === "right" ? t.onErrorContainer : t.onPrimaryContainer}
      />
    </View>
  );

  return (
    <View style={groupStyle(t, first, last, active)}>
      <Swipeable
        ref={swipe}
        enabled={!active && !select}
        friction={1.6}
        leftThreshold={72}
        rightThreshold={72}
        dragOffsetFromLeftEdge={24}
        dragOffsetFromRightEdge={24}
        renderLeftActions={action("left")}
        renderRightActions={action("right")}
        onSwipeableWillOpen={(direction) => {
          buzz.medium();
          // The value is the way the finger moved: right reveals the star, left reveals the bin.
          if (direction === "right") {
            saveReminder({ ...r, starred: !r.starred });
            swipe.current?.close();
          } else deleteReminder(r.id);
        }}
      >
        <View style={[styles.row, { backgroundColor: active ? t.surfaceRaised : t.surface }]}>
          {select ? (
            <IconButton icon={select.on ? "checkbox-marked" : "checkbox-blank-outline"} color={select.on ? t.primary : t.outline} selected={select.on} label={`Choose ${title}`} onPress={select.toggle} />
          ) : (
            <Checkbox checked={checked} label={checked ? `Mark ${title} not done` : `Complete ${title}`} onPress={toggle} />
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={spoken}
            accessibilityHint={select ? "Chooses the reminder" : "Opens the reminder"}
            accessibilityActions={[{ name: "delete", label: "Delete" }]}
            onAccessibilityAction={(e) => e.nativeEvent.actionName === "delete" && deleteReminder(r.id)}
            onPress={select ? select.toggle : onOpen}
            onLongPress={drag}
            delayLongPress={250}
            android_ripple={ripple(t)}
            style={({ pressed }) => [styles.body, pressed && Platform.OS !== "android" && { opacity: 0.6 }]}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: space.xs }}>
              <Txt v="item" lines={3} color={checked ? t.onSurfaceVariant : t.onSurface} style={[{ flexShrink: 1 }, checked && { textDecorationLine: "line-through" }]}>
                {title}
              </Txt>
              {r.starred && <Icon name="star" size={18} color={t.star} />}
            </View>
            {meta.length > 0 && (
              <View style={styles.meta}>
                {meta.map((m) => (
                  <View key={m.icon} style={styles.metaItem}>
                    <Icon name={m.icon} size={15} color={m.color ?? t.onSurfaceVariant} />
                    <Txt v="meta" lines={1} style={{ flexShrink: 1 }} color={m.icon === "folder" ? t.onSurfaceVariant : (m.color ?? t.onSurfaceVariant)}>
                      {m.text}
                    </Txt>
                  </View>
                ))}
              </View>
            )}
          </Pressable>
          {!!r.photos?.length && (
            <Pressable accessible={false} importantForAccessibility="no" onPress={select ? select.toggle : onOpen} onLongPress={drag} delayLongPress={250}>
              <Image source={{ uri: photoUri(r.photos[0]) }} resizeMethod="resize" style={[styles.photo, { backgroundColor: t.field }]} />
            </Pressable>
          )}
          {drag && onMove && <DragHandle drag={drag} label={title} onMove={onMove} />}
        </View>
      </Swipeable>
      {!last && !active && <Divider />}
      <DragRing active={!!active} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", paddingHorizontal: space.sm, minHeight: 64 },
  body: { flex: 1, minHeight: 64, justifyContent: "center", paddingVertical: space.md, paddingHorizontal: space.xs },
  meta: { flexDirection: "row", flexWrap: "wrap", columnGap: space.md, rowGap: 2, marginTop: 2 },
  metaItem: { flexDirection: "row", alignItems: "center", gap: space.xs, maxWidth: "100%" },
  photo: { width: 48, height: 48, borderRadius: shape.medium, marginHorizontal: space.xs },
  action: { flex: 1, justifyContent: "center", paddingHorizontal: space.xl },
});
