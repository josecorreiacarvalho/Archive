import { Image, ScrollView, StyleSheet, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";

export default function SettingsScreen() {
  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Ajustes</Text>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Card do Archive */}

        <View style={styles.card}>
          <View style={styles.appHeader}>
            <View style={styles.iconBox}>
              <Ionicons
                name="folder-open-outline"
                size={30}
                color="#67E8F9"
              />
            </View>

            <View style={styles.appInfo}>
              <Text style={styles.cardTitle}>Archive</Text>
              <Text style={styles.version}>Versão 1.0.6</Text>
            </View>
          </View>

          <Text style={styles.description}>
            Seus arquivos organizados, do seu jeito.
          </Text>

          <View style={styles.divider} />

          <View style={styles.sectionHeader}>
            <Ionicons
              name="shield-checkmark-outline"
              size={22}
              color="#67E8F9"
            />

            <Text style={styles.sectionTitle}>
              Acesso às pastas
            </Text>
          </View>

          <Text style={styles.description}>
            Escolha e autorize uma pasta nas abas Arquivos e
            Downloads. Cada aba lembra sua própria seleção.
          </Text>

          <Text style={styles.description}>
            Para esquecer uma pasta salva, toque no X vermelho
            ao lado de Trocar pasta. Seus arquivos serão mantidos.
          </Text>
        </View>

        {/* Card do desenvolvedor */}

        <View style={styles.developerCard}>
          <View style={styles.developerInfo}>
            <Text style={styles.developerLabel}>
              Desenvolvido por
            </Text>

            <Text style={styles.name}>
              José C Carvalho
            </Text>

            <Image
              source={require("../../assets/images/rubrica-dark.png")}
              style={styles.signature}
              resizeMode="contain"
              accessibilityLabel="Rubrica de José C Carvalho"
            />
          </View>

          <Image
            source={require("../../assets/images/foto-jose.png")}
            style={styles.photo}
            accessibilityLabel="Foto de José C Carvalho"
          />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "transparent",
  },

  header: {
    paddingTop: 160,
    paddingHorizontal: 20,
    paddingBottom: 10,
    alignItems: "center",
  },

  title: {
    color: "#FFFFFF",
    fontFamily: "Poppins_600SemiBold",
    fontSize: 25,
  },

  scroll: {
    flex: 1,
  },

  content: {
    paddingHorizontal: 20,
    paddingTop: 5,
    paddingBottom: 90,
    gap: 12,
  },

  card: {
    backgroundColor: "rgba(15,23,42,0.40)",
    borderWidth: 1,
    borderColor: "rgba(184,221,244,0.35)",
    borderRadius: 18,
    padding: 15,
    gap: 10,
  },

  appHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },

  iconBox: {
    width: 54,
    height: 54,
    borderRadius: 14,
    backgroundColor: "rgba(8,145,178,0.20)",
    alignItems: "center",
    justifyContent: "center",
  },

  appInfo: {
    justifyContent: "center",
  },

  cardTitle: {
    color: "#FFFFFF",
    fontFamily: "Poppins_600SemiBold",
    fontSize: 22,
  },

  version: {
    color: "#CBD5E1",
    fontFamily: "Poppins_500Medium",
    fontSize: 11,
  },

  description: {
    color: "#CBD5E1",
    fontFamily: "Poppins_400Regular",
    fontSize: 12,
    lineHeight: 19,
    textAlign: "center",
  },

  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },

  sectionTitle: {
    color: "#FFFFFF",
    fontFamily: "Poppins_600SemiBold",
    fontSize: 15,
  },

  divider: {
    height: 1,
    width: "100%",
    backgroundColor: "rgba(148,163,184,0.30)",
    marginVertical: 2,
  },

  developerCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "rgba(12,24,38,0.40)",
    borderWidth: 1,
    borderColor: "rgba(184,221,244,0.35)",
    borderRadius: 18,
    padding: 12,
    gap: 10,
  },

  developerInfo: {
    flex: 1,
    justifyContent: "center",
    alignItems: "flex-start",
  },

  developerLabel: {
    color: "#B8DDF4",
    fontFamily: "Poppins_400Regular",
    fontSize: 11,
    marginBottom: 5,
  },

  name: {
    color: "#FFFFFF",
    fontFamily: "Poppins_600SemiBold",
    fontSize: 16,
  },

  signature: {
    width: 130,
    height: 55,
    marginTop: 5,
  },

  photo: {
    width: 100,
    height: 130,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: "#E2E8F0",
    resizeMode: "cover",
  },
});
