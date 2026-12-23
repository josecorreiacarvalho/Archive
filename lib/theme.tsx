import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

export type ThemeMode = "light" | "dark";

const STORAGE_KEY = "@archive:theme";

const themes = {
  light: {
    background: "#DCEEFF",
    text: "#102B46",
    secondaryText: "#334F68",
    accent: "#0369A1",
    inactive: "#334F68",

    card: "rgba(255,255,255,0.65)",
    border: "rgba(255,255,255,0.90)",
    iconBox: "rgba(3,105,161,0.10)",
    divider: "rgba(3,105,161,0.15)",

    tabBar: "rgba(240,248,255,0.85)",
    tabBorder: "rgba(255,255,255,0.90)",

    modal: "rgba(240,248,255,0.97)",
    modalText: "#102B46",

    danger: "#DC2626",

    image: require("../assets/images/archive-fundo-claro.png"),
  },

  dark: {
    background: "#041532",
    text: "#FFFFFF",
    secondaryText: "#E0F2FE",
    accent: "#67E8F9",
    inactive: "#E0F2FE",

    card: "rgba(100,170,220,0.25)",
    border: "rgba(125,211,252,0.50)",
    iconBox: "rgba(125,211,252,0.20)",
    divider: "rgba(125,211,252,0.30)",

    tabBar: "rgba(100,170,220,0.25)",
    tabBorder: "rgba(125,211,252,0.50)",

    modal: "rgba(15,35,65,0.97)",
    modalText: "#FFFFFF",

    danger: "#F87171",

    image: require("../assets/images/archive-fundo-escuro.png"),
  },
};

type ThemeColors = (typeof themes)[ThemeMode];

type ThemeContextType = {
  mode: ThemeMode;
  colors: ThemeColors;
  isDark: boolean;
  ready: boolean;
  setTheme: (mode: ThemeMode) => Promise<void>;
};

const ThemeContext = createContext<ThemeContextType | null>(
  null
);

export function ThemeProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [mode, setMode] = useState<ThemeMode>("dark");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadTheme() {
      try {
        const saved = await AsyncStorage.getItem(STORAGE_KEY);

        if (
          active &&
          (saved === "light" || saved === "dark")
        ) {
          setMode(saved);
        }
      } catch (error) {
        console.warn("Erro ao carregar tema:", error);
      } finally {
        if (active) {
          setReady(true);
        }
      }
    }

    void loadTheme();

    return () => {
      active = false;
    };
  }, []);

  async function setTheme(nextMode: ThemeMode) {
    setMode(nextMode);

    try {
      await AsyncStorage.setItem(STORAGE_KEY, nextMode);
    } catch (error) {
      console.warn("Erro ao salvar tema:", error);
    }
  }

  return (
    <ThemeContext.Provider
      value={{
        mode,
        colors: themes[mode],
        isDark: mode === "dark",
        ready,
        setTheme,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useArchiveTheme() {
  const context = useContext(ThemeContext);

  if (!context) {
    throw new Error(
      "useArchiveTheme deve ser usado dentro de ThemeProvider."
    );
  }

  return context;
}