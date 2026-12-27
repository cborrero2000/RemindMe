// Colours for Android's date and time pickers. The datetimepicker package's own plugin always uses the light
// styles, which left white numbers on a light clock face in dark mode. AppCompat dialog themes do not work here:
// their window stays white in dark mode.
const { AndroidConfig, withAndroidStyles, withDangerousMod } = require("expo/config-plugins");
const fs = require("fs");
const path = require("path");

const styles = (light, accent, header, background) => `<?xml version="1.0" encoding="utf-8"?>
<resources>
  <style name="PickerDialog" parent="android:Theme.Material.${light}Dialog.Alert">
    <item name="android:colorAccent">${accent}</item>
    <item name="android:colorBackground">${background}</item>
    <item name="android:colorBackgroundFloating">${background}</item>
    <item name="android:datePickerStyle">@style/PickerDate</item>
    <item name="android:timePickerStyle">@style/PickerTime</item>
  </style>
  <style name="PickerDate" parent="android:Widget.Material.${light}DatePicker">
    <item name="android:headerBackground">${header}</item>
  </style>
  <style name="PickerTime" parent="android:Widget.Material.${light}TimePicker">
    <item name="android:headerBackground">${header}</item>
    <item name="android:numbersSelectorColor">${accent}</item>
  </style>
</resources>
`;

module.exports = (config) => {
  config = withDangerousMod(config, [
    "android",
    (c) => {
      const res = path.join(c.modRequest.platformProjectRoot, "app/src/main/res");
      const write = (dir, xml) => {
        fs.mkdirSync(path.join(res, dir), { recursive: true });
        fs.writeFileSync(path.join(res, dir, "pickers.xml"), xml);
      };
      write("values", styles("Light.", "#1F63E0", "#1F63E0", "#FFFFFF"));
      write("values-night", styles("", "#7FACFF", "#173A7D", "#26262B"));
      return c;
    },
  ]);
  return withAndroidStyles(config, (c) => {
    const { assignStylesValue, getAppThemeGroup } = AndroidConfig.Styles;
    const parent = getAppThemeGroup();
    const set = (name, value, add) => (c.modResults = assignStylesValue(c.modResults, { add, parent, name, value }));
    set("android:datePickerDialogTheme", "@style/PickerDialog", true);
    set("android:timePickerDialogTheme", "@style/PickerDialog", true);
    set("android:timePickerStyle", "@style/PickerTime", false);
    return c;
  });
};
