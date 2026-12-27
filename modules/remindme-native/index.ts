import { requireOptionalNativeModule } from "expo";

type RemindMeNative = {
  /** Lists for the home screen widget, see widgetLists() in src/logic.ts. */
  publish(json: string): void;
  /** Ids ticked on a widget and not applied by the app yet. */
  ticks(): string[];
  clearTicks(ids: string[]): void;
  /** Category whose widget was tapped to open the app, once. */
  takeOpen(): string | null;
  canPin(): boolean;
  pin(categoryId: string): boolean;
  /** Asks where to save and copies the file there. False when the person cancels. */
  saveFile(uri: string, name: string, mime: string): Promise<boolean>;
};

/** null on iPhone, on the web and in Expo Go. */
export default requireOptionalNativeModule<RemindMeNative>("RemindMeNative");
