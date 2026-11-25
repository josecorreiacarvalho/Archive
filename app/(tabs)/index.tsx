import { useState } from "react";
import { useRouter } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  Modal,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export default function HomeScreen() {
  const router = useRouter();
  const [alertTitle, setAlertTitle] = useState<string | null>(null);
  const insets = useSafeAreaInsets();

  return (
    <View style={styles.container}>
      <View
        style={[styles.header, { paddingTop: Math.max(140, insets.top + 130) }]}
      >
        <Text style={styles.title}>Seus arquivos organizados</Text>
        <Text style={styles.subtitle}>
          Explore suas pastas e encontre o que precisa.
        </Text>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {[
          {
            title: "Fotos",
            description: "Imagens e fotografias do celular",
            icon: "images-outline" as const,
          },
          {
            title: "Vídeos",
            description: "Seus vídeos em um só lugar",
            icon: "videocam-outline" as const,
          },
          {
            title: "Músicas",
            description: "Áudios e músicas armazenados",
            icon: "musical-notes-outline" as const,
          },
          {
            title: "Documentos",
            description: "PDFs, textos e outros documentos",
            icon: "document-text-outline" as const,
          },
        ].map((category) => (
          <Pressable
            key={category.title}
            style={({ pressed }) => [styles.card, pressed && styles.pressed]}
            onPress={() =>
              router.push({
                pathname: "/archive",
                params: { category: category.title },
              })
            }
            accessibilityRole="button"
          >
            <View style={styles.iconBox}>
              <Ionicons name={category.icon} size={30} color="#67E8F9" />
            </View>

            <View style={styles.cardText}>
              <Text style={styles.cardTitle}>{category.title}</Text>
              <Text style={styles.cardDescription}>{category.description}</Text>
            </View>

            <Ionicons name="chevron-forward" size={22} color="#CBD5E1" />
          </Pressable>
        ))}
      </ScrollView>

      <Modal
        visible={alertTitle !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setAlertTitle(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.alertCard}>
            <Text style={styles.alertTitle}>{alertTitle}</Text>

            <Text style={styles.alertMessage}>
              O acesso aos arquivos desta categoria será configurado na próxima
              etapa.
            </Text>

            <Pressable
              style={styles.alertButton}
              onPress={() => setAlertTitle(null)}
              accessibilityRole="button"
            >
              <Text style={styles.alertButtonText}>OK</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "transparent",
  },
  header: {
    paddingHorizontal: 22,
    paddingBottom: 18,
    alignItems: "center",
  },
  title: {
    fontFamily: "Poppins_600SemiBold",
    color: "#F1F5F9",
    fontSize: 23,
    textAlign: "center",
  },
  subtitle: {
    fontFamily: "Poppins_400Regular",
    color: "#CBD5E1",
    fontSize: 14,
    lineHeight: 21,
    textAlign: "center",
    marginTop: 8,
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 30,
    paddingBottom: 40,
    gap: 14,
  },
  card: {
    backgroundColor: "rgba(15, 23, 42, 0.65)",
    borderWidth: 1,
    borderColor: "rgba(148, 163, 184, 0.35)",
    borderRadius: 18,
    padding: 18,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  pressed: {
    opacity: 0.75,
  },
  iconBox: {
    width: 54,
    height: 54,
    borderRadius: 15,
    backgroundColor: "rgba(8, 145, 178, 0.20)",
    alignItems: "center",
    justifyContent: "center",
  },
  cardText: {
    flex: 1,
  },
  cardTitle: {
    fontFamily: "Poppins_600SemiBold",
    color: "#FFFFFF",
    fontSize: 18,
  },
  cardDescription: {
    fontFamily: "Poppins_400Regular",
    color: "#CBD5E1",
    fontSize: 13,
    lineHeight: 20,
    marginTop: 5,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.55)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  alertCard: {
    width: "100%",
    maxWidth: 340,
    backgroundColor: "rgba(15, 23, 42, 0.70)",
    borderWidth: 1,
    borderColor: "rgba(148, 163, 184, 0.35)",
    borderRadius: 20,
    padding: 24,
  },
  alertTitle: {
    color: "#FFFFFF",
    fontFamily: "Poppins_600SemiBold",
    fontSize: 20,
    marginBottom: 12,
  },
  alertMessage: {
    color: "#CBD5E1",
    fontFamily: "Poppins_400Regular",
    fontSize: 14,
    lineHeight: 23,
  },
  alertButton: {
    backgroundColor: "rgba(8, 145, 178, 0.80)",
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
    marginTop: 24,
  },
  alertButtonText: {
    color: "#FFFFFF",
    fontFamily: "Poppins_600SemiBold",
    fontSize: 15,
  },
});
