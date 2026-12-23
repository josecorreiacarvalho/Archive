import { Tabs } from "expo-router";
import { ImageBackground, StyleSheet } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";

import { useArchiveTheme } from "../../lib/theme";

export default function TabLayout() {
  const { colors } = useArchiveTheme();

  return (
    <ImageBackground
      source={colors.image}
      style={[
        styles.background,
        { backgroundColor: colors.background },
      ]}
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

          tabBarActiveTintColor: colors.accent,
          tabBarInactiveTintColor: colors.inactive,

          tabBarStyle: [
            styles.tabBar,
            {
              backgroundColor: colors.tabBar,
              borderColor: colors.tabBorder,
            },
          ],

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
                color={focused ? colors.accent : colors.inactive}
                size={25}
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
                name={
                  focused
                    ? "folder-open"
                    : "folder-open-outline"
                }
                color={focused ? colors.accent : colors.inactive}
                size={25}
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
                name={
                  focused ? "download" : "download-outline"
                }
                color={focused ? colors.accent : colors.inactive}
                size={25}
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
                name={
                  focused ? "settings" : "settings-outline"
                }
                color={focused ? colors.accent : colors.inactive}
                size={25}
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

    borderRadius: 18,
    borderWidth: 1,
    borderTopWidth: 1,

    elevation: 0,
    shadowOpacity: 0,
  },
});