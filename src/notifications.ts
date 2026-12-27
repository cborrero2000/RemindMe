import { Platform } from "react-native";
import * as Notifications from "expo-notifications";
import { planTriggers, REPEAT_LABEL, type Trigger } from "./logic";
import type { Reminder } from "./types";

const CHANNEL = "reminders";
const ACTIONS = "reminder-actions";
export const SNOOZE_MINUTES = 10;
const supported = Platform.OS !== "web";

export function setupNotifications() {
  if (!supported) return;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
  if (Platform.OS === "android") {
    Notifications.setNotificationChannelAsync(CHANNEL, {
      name: "Reminders",
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 200, 250],
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    }).catch(console.warn);
  }
  Notifications.setNotificationCategoryAsync(ACTIONS, [
    { identifier: "complete", buttonTitle: "Complete", options: { opensAppToForeground: true } },
    { identifier: "snooze", buttonTitle: `Snooze ${SNOOZE_MINUTES} min`, options: { opensAppToForeground: true } },
  ]).catch(console.warn);
}

export async function alertsAllowed(): Promise<boolean> {
  if (!supported) return true;
  return (await Notifications.getPermissionsAsync()).granted;
}

export async function askForAlerts(): Promise<boolean> {
  if (!supported) return true;
  if (await alertsAllowed()) return true;
  return (await Notifications.requestPermissionsAsync()).granted;
}

function toNative(t: Trigger): Notifications.NotificationTriggerInput {
  const T = Notifications.SchedulableTriggerInputTypes;
  const { kind, ...rest } = t as any;
  if (kind === "date") return { type: T.DATE, date: rest.at, channelId: CHANNEL };
  return { type: { daily: T.DAILY, weekly: T.WEEKLY, monthly: T.MONTHLY, yearly: T.YEARLY }[kind as "daily"], ...rest, channelId: CHANNEL };
}

let queue: Promise<unknown> = Promise.resolve();
let lastPlan = "";

/** Make the phone's alarms match the reminders. Calls run one after another. */
export function syncAlarms(reminders: Reminder[], force = false) {
  if (!supported) return;
  queue = queue
    .then(async () => {
      const now = Date.now();
      const plan = reminders.map((r) => ({ r, triggers: planTriggers(r, now) })).filter((p) => p.triggers.length);
      const key = JSON.stringify(plan.map((p) => [p.r.id, p.r.title, p.r.notes, p.triggers]));
      if (key === lastPlan && !force) return;
      await Notifications.cancelAllScheduledNotificationsAsync();
      for (const { r, triggers } of plan)
        for (let i = 0; i < triggers.length; i++)
          await Notifications.scheduleNotificationAsync({
            identifier: `${r.id}:${i}`,
            content: {
              title: r.title || "Reminder",
              body: r.notes || (r.repeat === "none" ? "Reminder" : REPEAT_LABEL[r.repeat]),
              data: { reminderId: r.id },
              categoryIdentifier: ACTIONS,
              sound: true,
              priority: Notifications.AndroidNotificationPriority.MAX,
            },
            trigger: toNative(triggers[i]),
          });
      lastPlan = key;
    })
    .catch((e) => {
      lastPlan = "";
      console.warn("Could not set alarms", e);
    });
}

/** Clear alerts already showing for some reminders. */
export async function dismissAlerts(...ids: string[]) {
  if (!supported) return;
  try {
    for (const n of await Notifications.getPresentedNotificationsAsync())
      if (ids.includes(n.request.content.data?.reminderId as string)) await Notifications.dismissNotificationAsync(n.request.identifier);
  } catch (e) {
    console.warn(e);
  }
}

export type AlertAction = { reminderId: string; action: "open" | "complete" | "snooze" };
export function onAlertAction(handler: (a: AlertAction) => void): () => void {
  if (!supported) return () => {};
  let last = "";
  const handle = (res: Notifications.NotificationResponse | null) => {
    const id = res?.notification.request.content.data?.reminderId;
    if (!res || typeof id !== "string") return;
    const key = `${res.notification.request.identifier}|${res.notification.date}|${res.actionIdentifier}`;
    if (key === last) return;
    last = key;
    Notifications.clearLastNotificationResponse();
    const a = res.actionIdentifier;
    handler({ reminderId: id, action: a === "complete" || a === "snooze" ? a : "open" });
  };
  const sub = Notifications.addNotificationResponseReceivedListener(handle);
  handle(Notifications.getLastNotificationResponse()); // the app was opened by the alert
  return () => sub.remove();
}
