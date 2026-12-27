import { MaterialCommunityIcons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import React, { useEffect, useRef } from "react";
import {
  AccessibilityInfo,
  Animated,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  TextStyle,
  View,
  ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useKeyboardSpace } from "./keyboard";
import { MAX_WIDTH, shape, space, Theme, TOUCH, type, useTheme } from "./theme";

export type IconName = React.ComponentProps<typeof MaterialCommunityIcons>["name"];
export const Icon = ({ name, size = 24, color }: { name: IconName; size?: number; color: string }) => (
  <MaterialCommunityIcons name={name} size={size} color={color} />
);

const canBuzz = Platform.OS !== "web";
export const buzz = {
  light: () => canBuzz && Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}),
  medium: () => canBuzz && Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {}),
};

export const ripple = (t: Theme, borderless = false) => ({ color: t.surfacePressed, borderless });

type TxtProps = { v?: keyof typeof type; color?: string; style?: StyleProp<TextStyle>; children: React.ReactNode; lines?: number; header?: boolean };
export function Txt({ v = "body", color, style, children, lines, header }: TxtProps) {
  const t = useTheme();
  return (
    <Text accessibilityRole={header ? "header" : undefined} numberOfLines={lines} style={[type[v], { color: color ?? t.onSurface }, style]}>
      {children}
    </Text>
  );
}

export function IconButton({ icon, label, onPress, color, size = 24, selected }: { icon: IconName; label: string; onPress: () => void; color?: string; size?: number; selected?: boolean }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={selected === undefined ? undefined : { selected }}
      onPress={onPress}
      android_ripple={ripple(t, true)}
      style={({ pressed }) => [styles.iconButton, pressed && Platform.OS !== "android" && { backgroundColor: t.surfacePressed }]}
    >
      <Icon name={icon} size={size} color={color ?? t.onSurface} />
    </Pressable>
  );
}

export function TextButton({ label, onPress, color, disabled, filled, style }: { label: string; onPress: () => void; color?: string; disabled?: boolean; filled?: boolean; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      android_ripple={ripple(t)}
      style={({ pressed }) => [
        styles.textButton,
        { backgroundColor: filled ? t.primary : pressed && Platform.OS !== "android" ? t.surfacePressed : "transparent" },
        disabled && { opacity: 0.4 },
        style,
      ]}
    >
      <Txt v="item" color={color ?? (filled ? t.onPrimary : t.onSurface)}>
        {label}
      </Txt>
    </Pressable>
  );
}

export function Chip({ icon, label, onPress, selected, onClear }: { icon?: IconName; label: string; onPress: () => void; selected?: boolean; onClear?: () => void }) {
  const t = useTheme();
  const color = selected ? t.onPrimaryContainer : t.onSurface;
  return (
    <View style={[styles.chip, { backgroundColor: selected ? t.primaryContainer : t.field }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ selected: !!selected }}
        onPress={onPress}
        android_ripple={ripple(t)}
        style={[styles.chipBody, onClear && { paddingRight: space.xs }]}
      >
        {icon && <Icon name={icon} size={18} color={color} />}
        <Txt v="label" color={color}>
          {label}
        </Txt>
      </Pressable>
      {onClear && (
        <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${label}`} onPress={onClear} style={styles.chipClear}>
          <Icon name="close" size={18} color={color} />
        </Pressable>
      )}
    </View>
  );
}

export function Checkbox({ checked, onPress, label, small }: { checked: boolean; onPress: () => void; label: string; small?: boolean }) {
  const t = useTheme();
  const scale = useRef(new Animated.Value(1)).current;
  const size = small ? 22 : 26;
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked }}
      onPress={() => {
        buzz.light();
        Animated.sequence([
          Animated.timing(scale, { toValue: 0.8, duration: 70, useNativeDriver: canBuzz }),
          Animated.spring(scale, { toValue: 1, friction: 4, useNativeDriver: canBuzz }),
        ]).start();
        onPress();
      }}
      style={styles.checkTouch}
    >
      <Animated.View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          borderWidth: checked ? 0 : 2,
          borderColor: t.outline,
          backgroundColor: checked ? t.primary : "transparent",
          alignItems: "center",
          justifyContent: "center",
          transform: [{ scale }],
        }}
      >
        {checked && <Icon name="check-bold" size={size * 0.62} color={t.onPrimary} />}
      </Animated.View>
    </Pressable>
  );
}

export function DragHandle({ drag, label, onMove }: { drag: () => void; label: string; onMove: (by: -1 | 1) => void }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Move ${label}`}
      accessibilityHint="Drag to change the order"
      accessibilityActions={[
        { name: "decrement", label: "Move up" },
        { name: "increment", label: "Move down" },
      ]}
      onAccessibilityAction={(e) => {
        const by = e.nativeEvent.actionName === "decrement" ? -1 : 1;
        onMove(by);
        AccessibilityInfo.announceForAccessibility?.(by < 0 ? "Moved up" : "Moved down");
      }}
      onPressIn={drag}
      hitSlop={4}
      style={styles.handle}
    >
      <Icon name="drag-horizontal-variant" size={24} color={t.outline} />
    </Pressable>
  );
}

/** Rows that sit together look like one rounded One UI card. */
export function groupStyle(t: Theme, first: boolean, last: boolean, active = false): ViewStyle {
  return {
    backgroundColor: active ? t.surfaceRaised : t.surface,
    borderTopLeftRadius: first || active ? shape.card : 0,
    borderTopRightRadius: first || active ? shape.card : 0,
    borderBottomLeftRadius: last || active ? shape.card : 0,
    borderBottomRightRadius: last || active ? shape.card : 0,
    overflow: "hidden",
  };
}
/**
 * Outline for the row being dragged. It is a layer on top, not a border on the row:
 * taking a border off a rounded, clipped view leaves its content blank on Android.
 */
export function DragRing({ active }: { active: boolean }) {
  const t = useTheme();
  if (!active) return null;
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderWidth: 2, borderColor: t.primary, borderRadius: shape.card }]} />;
}
export function Divider({ inset = 60 }: { inset?: number }) {
  const t = useTheme();
  return <View style={{ height: 1, marginLeft: inset, marginRight: space.xl, backgroundColor: t.outlineVariant }} />;
}

export function Row({ icon, iconColor, title, value, onPress, right, selected, danger }: { icon?: IconName; iconColor?: string; title: string; value?: string; onPress: () => void; right?: React.ReactNode; selected?: boolean; danger?: boolean }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={value ? `${title}, ${value}` : title}
      accessibilityState={selected === undefined ? undefined : { selected }}
      onPress={onPress}
      android_ripple={ripple(t)}
      style={({ pressed }) => [styles.row, pressed && Platform.OS !== "android" && { backgroundColor: t.surfacePressed }]}
    >
      {icon && <Icon name={icon} color={danger ? t.error : (iconColor ?? t.onSurfaceVariant)} />}
      <View style={{ flex: 1 }}>
        <Txt v="item" color={danger ? t.error : t.onSurface}>
          {title}
        </Txt>
        {!!value && (
          <Txt v="meta" color={t.onSurfaceVariant}>
            {value}
          </Txt>
        )}
      </View>
      {right}
      {selected && <Icon name="check" color={t.primary} />}
    </Pressable>
  );
}

export function Card({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  return <View style={[{ backgroundColor: t.surface, borderRadius: shape.card, overflow: "hidden" }, style]}>{children}</View>;
}

/** Top bar whose small title fades in once the big title scrolls away. */
export function TopBar({ title, onBack, collapsed, children }: { title?: string; onBack?: () => void; collapsed?: boolean; children?: React.ReactNode }) {
  const fade = useRef(new Animated.Value(collapsed ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(fade, { toValue: collapsed ? 1 : 0, duration: 160, useNativeDriver: canBuzz }).start();
  }, [collapsed, fade]);
  return (
    <View style={styles.topBar}>
      {onBack && <IconButton icon="chevron-left" size={32} label="Back" onPress={onBack} />}
      <Animated.View style={{ flex: 1, opacity: fade, paddingLeft: onBack ? 0 : space.md }} importantForAccessibility="no-hide-descendants" aria-hidden>
        {!!title && (
          <Txt v="title" lines={1}>
            {title}
          </Txt>
        )}
      </Animated.View>
      {children}
    </View>
  );
}

export function BigTitle({ title, subtitle }: { title: string; subtitle?: string }) {
  const t = useTheme();
  return (
    <View style={{ paddingHorizontal: space.md, paddingTop: space.xl, paddingBottom: space.xl }}>
      <Txt v="hero" header>
        {title}
      </Txt>
      {!!subtitle && (
        <Txt v="label" color={t.onSurfaceVariant} style={{ marginTop: space.xs }}>
          {subtitle}
        </Txt>
      )}
    </View>
  );
}

/** Room at the end of a list that runs behind the phone's navigation bar. */
export const useListEnd = () => useSafeAreaInsets().bottom + space.xxl;

export function Screen({ children }: { children: React.ReactNode }) {
  const t = useTheme();
  const keyboard = useKeyboardSpace();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: t.background, paddingTop: insets.top, paddingBottom: keyboard, paddingLeft: insets.left, paddingRight: insets.right }}>
      <View style={{ flex: 1, width: "100%", maxWidth: MAX_WIDTH, alignSelf: "center" }}>{children}</View>
    </View>
  );
}

export function Sheet({ title, visible, onClose, children }: { title: string; visible: boolean; onClose: () => void; children: React.ReactNode }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardSpace();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <View style={{ flex: 1, justifyContent: "flex-end", paddingTop: insets.top, paddingBottom: keyboard }}>
        <Pressable accessibilityLabel="Close" accessibilityRole="button" onPress={onClose} style={[StyleSheet.absoluteFill, { backgroundColor: t.scrim }]} />
        <View
          accessibilityViewIsModal
          style={[styles.sheet, { backgroundColor: t.dark ? t.surfaceRaised : t.surface, marginBottom: keyboard ? space.sm : Math.max(insets.bottom, space.md) }]}
        >
          <Txt v="title" header style={{ paddingHorizontal: space.xl, paddingBottom: space.sm }}>
            {title}
          </Txt>
          <ScrollView keyboardShouldPersistTaps="handled" style={{ flexGrow: 0 }}>
            {children}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

export function Empty({ icon, title, text }: { icon: IconName; title: string; text: string }) {
  const t = useTheme();
  return (
    <View style={{ alignItems: "center", paddingVertical: space.xxxl, paddingHorizontal: space.xl, gap: space.sm }}>
      <Icon name={icon} size={48} color={t.outline} />
      <Txt v="title" style={{ textAlign: "center" }}>
        {title}
      </Txt>
      <Txt color={t.onSurfaceVariant} style={{ textAlign: "center" }}>
        {text}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  iconButton: { width: TOUCH, height: TOUCH, borderRadius: TOUCH / 2, alignItems: "center", justifyContent: "center" },
  textButton: { minHeight: TOUCH, borderRadius: shape.full, paddingHorizontal: space.xl, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  chip: { height: TOUCH, borderRadius: shape.full, flexDirection: "row", overflow: "hidden" },
  chipBody: { flexDirection: "row", alignItems: "center", gap: space.sm, paddingHorizontal: space.lg },
  chipClear: { width: 40, alignItems: "center", justifyContent: "center" },
  checkTouch: { width: TOUCH, height: TOUCH, alignItems: "center", justifyContent: "center" },
  handle: { width: TOUCH, height: TOUCH, alignItems: "center", justifyContent: "center" },
  row: { minHeight: 60, flexDirection: "row", alignItems: "center", gap: space.lg, paddingHorizontal: space.xl, paddingVertical: space.md },
  topBar: { height: 56, flexDirection: "row", alignItems: "center", paddingHorizontal: space.sm },
  sheet: { width: "94%", maxWidth: 560, maxHeight: "85%", alignSelf: "center", borderRadius: shape.card, paddingTop: space.xl, paddingBottom: space.md, overflow: "hidden" },
});
