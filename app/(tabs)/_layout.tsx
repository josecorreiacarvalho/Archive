import { Tabs, usePathname } from "expo-router";
import { ImageBackground, StyleSheet } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";

export default function TabLayout() {
  const pathname = usePathname();

  const fundo = pathname.endsWith("/settings")
    ? require("../../assets/images/archive-ajustes.png")
    : pathname.endsWith("/downloads")
      ? require("../../assets/images/archive-downloads.png")
      : pathname.endsWith("/archive")
        ? require("../../assets/images/archive-arquivos.png")
        : require("../../assets/images/archive-inicio.png");

  return (
    <ImageBackground
      source={fundo}
      style={styles.background}
      resizeMode="cover"
    >
      <Tabs
        screenOptions={{
          headerShown: false,

          sceneStyle: {
            backgroundColor: "transparent",
          },

          tabBarShowLabel: true,

          tabBarLabelStyle: {
            fontFamily: "Poppins_500Medium",
            fontSize: 10,
            marginTop: -2,
          },

          tabBarIconStyle: {
            marginTop: -3,
          },

          tabBarActiveTintColor: "#67E8F9",
          tabBarInactiveTintColor: "#CBD5E1",

          tabBarStyle: styles.tabBar,

          tabBarItemStyle: {
            paddingVertical: 3,
          },
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: "Início",
            tabBarIcon: ({ focused }) => (
              <Ionicons
                name={focused ? "grid" : "grid-outline"}
                color={focused ? "#67E8F9" : "#CBD5E1"}
                size={23}
              />
            ),
          }}
        />

        <Tabs.Screen
          name="archive"
          options={{
            title: "Arquivos",
            tabBarIcon: ({ focused }) => (
              <Ionicons
                name={focused ? "folder-open" : "folder-open-outline"}
                color={focused ? "#67E8F9" : "#CBD5E1"}
                size={23}
              />
            ),
          }}
        />

        <Tabs.Screen
          name="downloads"
          options={{
            title: "Downloads",
            tabBarIcon: ({ focused }) => (
              <Ionicons
                name={focused ? "download" : "download-outline"}
                color={focused ? "#67E8F9" : "#CBD5E1"}
                size={23}
              />
            ),
          }}
        />

        <Tabs.Screen
          name="settings"
          options={{
            title: "Ajustes",
            tabBarIcon: ({ focused }) => (
              <Ionicons
                name={focused ? "settings" : "settings-outline"}
                color={focused ? "#67E8F9" : "#CBD5E1"}
                size={23}
              />
            ),
          }}
        />
      </Tabs>
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  background: {
    flex: 1,
  },

  tabBar: {
    position: "absolute",

    left: 0,
    right: 0,
    marginHorizontal: 20,
    bottom: 10,

    height: 60,

    paddingTop: 5,
    paddingBottom: 5,

    backgroundColor: "rgba(12,24,38,0.30)",

    borderRadius: 18,
    borderWidth: 1,
    borderTopWidth: 1,
    borderColor: "rgba(184,221,244,0.35)",

    elevation: 0,
    shadowOpacity: 0,
  },
});
