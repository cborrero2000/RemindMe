import DateTimePicker, { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import React, { useEffect, useState } from "react";
import { Platform, Pressable, TextInput, View } from "react-native";
import { atHour, addDays, DEFAULT_CATEGORY, formatDue, REPEAT_LABEL, timePresets } from "./logic";
import { useStore } from "./store";
import { CATEGORY_COLORS, CategoryColor, shape, space, TOUCH, type, useTheme } from "./theme";
import type { Category, Repeat } from "./types";
import { Icon, Row, Sheet, TextButton, Txt } from "./ui";

function pickOnAndroid(initial: number, color: string, onPick: (t: number) => void) {
  const buttons = { positiveButton: { label: "OK", textColor: color }, negativeButton: { label: "Cancel", textColor: color } };
  DateTimePickerAndroid.open({
    ...buttons,
    value: new Date(initial),
    mode: "date",
    minimumDate: new Date(new Date().setHours(0, 0, 0, 0)),
    onChange: (e, date) => {
      if (e.type !== "set" || !date) return;
      DateTimePickerAndroid.open({
        ...buttons,
        value: new Date(initial),
        mode: "time",
        onChange: (e2, time) => {
          if (e2.type !== "set" || !time) return;
          onPick(new Date(date.getFullYear(), date.getMonth(), date.getDate(), time.getHours(), time.getMinutes()).getTime());
        },
      });
    },
  });
}

const toInput = (t: number) => {
  const d = new Date(t);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

export function TimeSheet({ visible, value, onClose, onPick }: { visible: boolean; value: number | null; onClose: () => void; onPick: (t: number | null) => void }) {
  const t = useTheme();
  const [custom, setCustom] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (visible) {
      setNow(Date.now());
      setCustom(null);
    }
  }, [visible]);
  const start = value && value > now ? value : atHour(addDays(now, 1), 9);
  const choose = (at: number | null) => {
    onClose();
    onPick(at);
  };
  return (
    <Sheet title="When?" visible={visible} onClose={onClose}>
      {timePresets(now).map((p) => (
        <Row key={p.label} icon="clock-outline" title={p.label} value={formatDue(p.at, now)} onPress={() => choose(p.at)} />
      ))}
      <Row
        icon="calendar-month-outline"
        title="Pick date and time"
        onPress={() => {
          if (Platform.OS === "android") {
            onClose();
            pickOnAndroid(start, t.primary, onPick);
          } else setCustom(start);
        }}
      />
      {custom !== null && (
        <View style={{ paddingHorizontal: space.xl, gap: space.md }}>
          {Platform.OS === "web" ? (
            React.createElement("input", {
              type: "datetime-local",
              "aria-label": "Date and time",
              value: toInput(custom),
              onChange: (e: any) => e.target.value && setCustom(new Date(e.target.value).getTime()),
              style: { ...type.body, height: TOUCH, padding: space.md, border: 0, borderRadius: shape.medium, background: t.field, color: t.onSurface, colorScheme: t.dark ? "dark" : "light" },
            })
          ) : (
            <DateTimePicker value={new Date(custom)} mode="datetime" display="spinner" minimumDate={new Date()} onChange={(_, d) => d && setCustom(d.getTime())} />
          )}
          <TextButton filled label="Set time" onPress={() => choose(custom)} />
        </View>
      )}
      {value !== null && <Row icon="bell-off-outline" title="Remove time" danger onPress={() => choose(null)} />}
    </Sheet>
  );
}

export function RepeatSheet({ visible, value, onClose, onPick }: { visible: boolean; value: Repeat; onClose: () => void; onPick: (r: Repeat) => void }) {
  return (
    <Sheet title="Repeat" visible={visible} onClose={onClose}>
      {(Object.keys(REPEAT_LABEL) as Repeat[]).map((r) => (
        <Row
          key={r}
          title={REPEAT_LABEL[r]}
          selected={r === value}
          onPress={() => {
            onPick(r);
            onClose();
          }}
        />
      ))}
    </Sheet>
  );
}

export function CategoryPicker({ visible, value, onClose, onPick }: { visible: boolean; value: string; onClose: () => void; onPick: (id: string) => void }) {
  const t = useTheme();
  const { data } = useStore();
  return (
    <Sheet title="Category" visible={visible} onClose={onClose}>
      {data.categories.map((c) => (
        <Row
          key={c.id}
          icon="folder"
          iconColor={t.category[c.color]}
          title={c.name}
          selected={c.id === value}
          onPress={() => {
            onPick(c.id);
            onClose();
          }}
        />
      ))}
    </Sheet>
  );
}

/** category: undefined = closed, null = new, otherwise edit. */
export function CategoryEditor({ category, onClose, onDeleted }: { category: Category | null | undefined; onClose: () => void; onDeleted?: () => void }) {
  const t = useTheme();
  const { data, saveCategory, deleteCategory } = useStore();
  const [name, setName] = useState("");
  const [color, setColor] = useState<CategoryColor>("green");
  const [confirm, setConfirm] = useState(false);
  const open = category !== undefined;
  useEffect(() => {
    if (!open) return;
    setConfirm(false);
    setName(category?.name ?? "");
    setColor(category?.color ?? CATEGORY_COLORS[data.categories.length % CATEGORY_COLORS.length]);
    // Only when it opens: typing must not be reset by other updates.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const count = category ? data.reminders.filter((r) => r.categoryId === category.id).length : 0;
  const save = () => {
    if (!name.trim()) return;
    saveCategory({ id: category?.id, name: name.trim(), color });
    onClose();
  };
  return (
    <Sheet title={category ? "Edit category" : "New category"} visible={open} onClose={onClose}>
      <View style={{ paddingHorizontal: space.xl, gap: space.lg, paddingTop: space.sm }}>
        <TextInput
          accessibilityLabel="Category name"
          autoFocus={!category}
          value={name}
          onChangeText={setName}
          onSubmitEditing={save}
          returnKeyType="done"
          maxLength={40}
          placeholder="Name, for example Groceries"
          placeholderTextColor={t.onSurfaceVariant}
          selectionColor={t.primary}
          style={[type.body, { minHeight: 52, borderRadius: shape.large, backgroundColor: t.field, color: t.onSurface, paddingHorizontal: space.lg }]}
        />
        <View style={{ flexDirection: "row", flexWrap: "wrap" }} accessibilityRole="radiogroup">
          {CATEGORY_COLORS.map((c) => (
            <Pressable
              key={c}
              accessibilityRole="radio"
              accessibilityLabel={c}
              accessibilityState={{ checked: c === color }}
              onPress={() => setColor(c)}
              style={{ width: "25%", height: 56, alignItems: "center", justifyContent: "center" }}
            >
              <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: t.category[c], alignItems: "center", justifyContent: "center" }}>
                {c === color && <Icon name="check-bold" size={22} color={t.onCategory} />}
              </View>
            </Pressable>
          ))}
        </View>
        {confirm && (
          <Txt color={t.error}>
            {count ? `This also deletes its ${count} reminder${count === 1 ? "" : "s"}. ` : ""}Tap Delete again to confirm.
          </Txt>
        )}
      </View>
      <View style={{ flexDirection: "row", justifyContent: "space-evenly", paddingTop: space.sm }}>
        {category && category.id !== DEFAULT_CATEGORY && (
          <TextButton
            label="Delete"
            color={t.error}
            onPress={() => {
              if (!confirm) return setConfirm(true);
              onClose();
              deleteCategory(category.id);
              onDeleted?.();
            }}
          />
        )}
        <TextButton label="Cancel" onPress={onClose} />
        <TextButton label="Save" color={t.primary} disabled={!name.trim()} onPress={save} />
      </View>
    </Sheet>
  );
}
