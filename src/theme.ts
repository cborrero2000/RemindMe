// The only file allowed to contain colour values. Everything else uses tokens.
import { createContext, useContext } from "react";

export const CATEGORY_COLORS = ["blue", "green", "orange", "red", "purple", "teal", "pink", "gray"] as const;
export type CategoryColor = (typeof CATEGORY_COLORS)[number];

type Palette = {
  dark: boolean;
  background: string;
  surface: string;
  surfaceRaised: string;
  surfacePressed: string;
  field: string;
  onSurface: string;
  onSurfaceVariant: string;
  outline: string;
  outlineVariant: string;
  primary: string;
  onPrimary: string;
  primaryContainer: string;
  onPrimaryContainer: string;
  star: string;
  error: string;
  onError: string;
  errorContainer: string;
  onErrorContainer: string;
  inverseSurface: string;
  inverseOnSurface: string;
  inversePrimary: string;
  scrim: string;
  photoBackground: string;
  onPhoto: string;
  category: Record<CategoryColor, string>;
  onCategory: string;
};

const light: Palette = {
  dark: false,
  background: "#F1F2F6",
  surface: "#FFFFFF",
  surfaceRaised: "#FFFFFF",
  surfacePressed: "#E6E8EE",
  field: "#E7E9EF",
  onSurface: "#0B0B0F",
  onSurfaceVariant: "#5A5D67",
  outline: "#82858F",
  outlineVariant: "#E3E5EA",
  primary: "#1F63E0",
  onPrimary: "#FFFFFF",
  primaryContainer: "#DCE7FF",
  onPrimaryContainer: "#0A3A94",
  star: "#B86E00",
  error: "#C62828",
  onError: "#FFFFFF",
  errorContainer: "#FFE0DD",
  onErrorContainer: "#7A1210",
  inverseSurface: "#2C2D33",
  inverseOnSurface: "#F5F5F8",
  inversePrimary: "#A9C6FF",
  scrim: "rgba(0,0,0,0.45)",
  photoBackground: "#000000",
  onPhoto: "#FFFFFF",
  category: {
    blue: "#1F63E0",
    green: "#1B7F3B",
    orange: "#B85600",
    red: "#C62828",
    purple: "#7A3FD1",
    teal: "#00727F",
    pink: "#BE2B73",
    gray: "#5A5D67",
  },
  onCategory: "#FFFFFF",
};

const dark: Palette = {
  dark: true,
  background: "#000000",
  surface: "#19191C",
  surfaceRaised: "#26262B",
  surfacePressed: "#2E2E34",
  field: "#26262B",
  onSurface: "#F6F6F8",
  onSurfaceVariant: "#A8ABB5",
  outline: "#83868F",
  outlineVariant: "#2D2D33",
  primary: "#7FACFF",
  onPrimary: "#04245F",
  primaryContainer: "#173A7D",
  onPrimaryContainer: "#DCE7FF",
  star: "#FFC24D",
  error: "#FF8A80",
  onError: "#4A0503",
  errorContainer: "#5C1512",
  onErrorContainer: "#FFDAD6",
  inverseSurface: "#E9E9EE",
  inverseOnSurface: "#1B1B1F",
  inversePrimary: "#1F63E0",
  scrim: "rgba(0,0,0,0.65)",
  photoBackground: "#000000",
  onPhoto: "#FFFFFF",
  category: {
    blue: "#7FACFF",
    green: "#6FD58B",
    orange: "#FFB067",
    red: "#FF8A80",
    purple: "#C3A0FF",
    teal: "#5FD3DF",
    pink: "#FF93C2",
    gray: "#B4B7C1",
  },
  onCategory: "#101014",
};

export const palettes = { light, dark };
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 } as const;
export const shape = { small: 8, medium: 12, large: 16, card: 26, full: 999 } as const;
export const type = {
  hero: { fontSize: 34, lineHeight: 42, fontWeight: "700" },
  title: { fontSize: 20, lineHeight: 26, fontWeight: "600" },
  item: { fontSize: 17, lineHeight: 23, fontWeight: "500" },
  body: { fontSize: 16, lineHeight: 22, fontWeight: "400" },
  label: { fontSize: 14, lineHeight: 19, fontWeight: "600" },
  meta: { fontSize: 13, lineHeight: 18, fontWeight: "400" },
} as const;
export const TOUCH = 48;
export const MAX_WIDTH = 720;

export const ThemeContext = createContext<Palette>(light);
export const useTheme = () => useContext(ThemeContext);
export type Theme = Palette;
