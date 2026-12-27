import React, { useState } from "react";
import { FlatList, Image, Modal, Platform, Pressable, ScrollView, StyleProp, StyleSheet, useWindowDimensions, View, ViewStyle } from "react-native";
import { Gesture, GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler";
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { photoUri, PhotoSource, pickPhotos } from "./photos";
import { useStore } from "./store";
import { shape, space, useTheme } from "./theme";
import type { PhotoTarget } from "./types";
import { Icon, IconButton, ripple, Row, Sheet, Txt } from "./ui";

const THUMB = 88;
const MAX_ZOOM = 5;

/** "Take a photo" or "Choose from gallery". */
export function AddPhotoSheet({ target, visible, onClose, onAdd }: { target: PhotoTarget; visible: boolean; onClose: () => void; onAdd: (names: string[]) => void }) {
  const { showSnack } = useStore();
  const pick = async (from: PhotoSource) => {
    onClose();
    try {
      const names = await pickPhotos(from, target);
      if (names === "denied") showSnack("Allow the camera for RemindMe in your phone's settings to take photos");
      else if (names.length) onAdd(names);
    } catch (e) {
      console.warn(e);
      showSnack("Could not add that photo");
    }
  };
  return (
    <Sheet title="Add photo" visible={visible} onClose={onClose}>
      {Platform.OS !== "web" && <Row icon="camera-outline" title="Take a photo" onPress={() => pick("camera")} />}
      <Row icon="image-multiple-outline" title="Choose from gallery" onPress={() => pick("gallery")} />
    </Sheet>
  );
}

/** Row of previews. Tapping one opens it full screen. */
export function PhotoStrip({ photos, onAdd, onRemove, style }: { photos: string[]; onAdd: () => void; onRemove: (name: string) => void; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  const [open, setOpen] = useState<number | null>(null);
  return (
    <>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flexGrow: 0 }} contentContainerStyle={[{ gap: space.sm }, style]}>
        {photos.map((p, i) => (
          <Pressable key={p} accessibilityRole="imagebutton" accessibilityLabel={`Photo ${i + 1} of ${photos.length}`} accessibilityHint="Opens full screen" onPress={() => setOpen(i)}>
            <Image source={{ uri: photoUri(p) }} resizeMethod="resize" style={[styles.thumb, { backgroundColor: t.field }]} />
          </Pressable>
        ))}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add another photo"
          onPress={onAdd}
          android_ripple={ripple(t)}
          style={[styles.thumb, { backgroundColor: t.field, alignItems: "center", justifyContent: "center", overflow: "hidden" }]}
        >
          <Icon name="image-plus" color={t.primary} />
        </Pressable>
      </ScrollView>
      {open !== null && (
        <PhotoViewer
          photos={photos}
          start={open}
          onClose={() => setOpen(null)}
          onRemove={(name) => {
            setOpen(null);
            onRemove(name);
          }}
        />
      )}
    </>
  );
}

function PhotoViewer({ photos, start, onClose, onRemove }: { photos: string[]; start: number; onClose: () => void; onRemove: (name: string) => void }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [index, setIndex] = useState(start);
  const [zoomed, setZoomed] = useState(false);
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <GestureHandlerRootView style={{ flex: 1, backgroundColor: t.photoBackground }}>
        <FlatList
          key={width} // folding or turning the phone changes the page width
          horizontal
          pagingEnabled
          scrollEnabled={!zoomed}
          showsHorizontalScrollIndicator={false}
          data={photos}
          keyExtractor={(p) => p}
          initialScrollIndex={index}
          getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
          onMomentumScrollEnd={(e) => setIndex(Math.max(0, Math.min(photos.length - 1, Math.round(e.nativeEvent.contentOffset.x / width))))}
          renderItem={({ item, index: i }) => <ZoomPhoto uri={photoUri(item)} label={`Photo ${i + 1} of ${photos.length}`} width={width} height={height} onZoom={setZoomed} />}
        />
        <View style={[styles.bar, { paddingTop: insets.top, backgroundColor: t.scrim }]}>
          <IconButton icon="close" label="Close photo" color={t.onPhoto} onPress={onClose} />
          <Txt v="item" color={t.onPhoto} style={{ flex: 1, textAlign: "center" }}>
            {photos.length > 1 ? `${index + 1} of ${photos.length}` : ""}
          </Txt>
          <IconButton icon="trash-can-outline" label="Remove photo" color={t.onPhoto} onPress={() => onRemove(photos[index])} />
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

/** Pinch or double tap to zoom, drag to move around while zoomed in. */
function ZoomPhoto({ uri, label, width, height, onZoom }: { uri: string; label: string; width: number; height: number; onZoom: (on: boolean) => void }) {
  const [zoomed, setZoomed] = useState(false);
  const scale = useSharedValue(1);
  const from = useSharedValue(1);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const fromX = useSharedValue(0);
  const fromY = useSharedValue(0);
  const tell = (on: boolean) => {
    setZoomed(on);
    onZoom(on);
  };
  const clamp = (v: number, max: number) => {
    "worklet";
    return Math.max(-max, Math.min(max, v));
  };
  const settle = (to: number) => {
    "worklet";
    const s = to < 1.1 ? 1 : Math.min(to, MAX_ZOOM);
    scale.value = withTiming(s);
    x.value = withTiming(clamp(x.value, (width * (s - 1)) / 2));
    y.value = withTiming(clamp(y.value, (height * (s - 1)) / 2));
    runOnJS(tell)(s > 1);
  };
  const pinch = Gesture.Pinch()
    .onStart(() => {
      from.value = scale.value;
    })
    .onUpdate((e) => {
      scale.value = Math.max(0.8, Math.min(MAX_ZOOM * 1.2, from.value * e.scale));
    })
    .onEnd(() => settle(scale.value));
  const pan = Gesture.Pan()
    .enabled(zoomed)
    .averageTouches(true)
    .onStart(() => {
      fromX.value = x.value;
      fromY.value = y.value;
    })
    .onUpdate((e) => {
      x.value = clamp(fromX.value + e.translationX, (width * (scale.value - 1)) / 2);
      y.value = clamp(fromY.value + e.translationY, (height * (scale.value - 1)) / 2);
    });
  const twice = Gesture.Tap()
    .numberOfTaps(2)
    .onEnd((e) => {
      if (scale.value > 1) return settle(1);
      const s = 2.5;
      x.value = (width / 2 - e.x) * (s - 1); // zoom towards the finger
      y.value = (height / 2 - e.y) * (s - 1);
      settle(s);
    });
  const moved = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { translateY: y.value }, { scale: scale.value }] }));
  return (
    <GestureDetector gesture={Gesture.Simultaneous(pinch, pan, twice)}>
      <View style={{ width, height, overflow: "hidden" }}>
        <Animated.Image accessibilityRole="image" accessibilityLabel={label} source={{ uri }} resizeMode="contain" resizeMethod="scale" style={[{ width, height }, moved]} />
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  thumb: { width: THUMB, height: THUMB, borderRadius: shape.large },
  bar: { position: "absolute", top: 0, left: 0, right: 0, flexDirection: "row", alignItems: "center", paddingHorizontal: space.sm },
});
