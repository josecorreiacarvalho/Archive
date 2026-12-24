import { useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import Constants from "expo-constants";
import { useArchiveTheme } from "../../lib/theme";

import ArchiveStorage, { type TrashInfo } from "../../modules/archive-storage";

import { invalidateStorage } from "../../lib/storageRevision";

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return "0 B";
  }

  const units = ["B", "KB", "MB", "GB", "TB"];

  const index = Math.min(
    units.length - 1,
    Math.max(0, Math.floor(Math.log(bytes) / Math.log(1024))),
  );

  const value = bytes / Math.pow(1024, index);

  return (
    value.toLocaleString("pt-BR", {
      maximumFractionDigits: 2,
    }) +
    " " +
    units[index]
  );
}

export default function SettingsScreen() {
  const { mode, colors, setTheme, isDark } = useArchiveTheme();
  const styles = createStyles(colors, isDark);
  const [trashVisible, setTrashVisible] = useState(false);

  const [trashInfo, setTrashInfo] = useState<TrashInfo | null>(null);

  const [busy, setBusy] = useState(false);

  const [confirmEmpty, setConfirmEmpty] = useState(false);

  const [message, setMessage] = useState("");

  const lock = useRef(false);

  async function openTrash() {
    if (lock.current) return;

    lock.current = true;

    setTrashVisible(true);
    setConfirmEmpty(false);
    setTrashInfo(null);
    setMessage("");
    setBusy(true);

    try {
      if (
        !ArchiveStorage ||
        typeof ArchiveStorage.getTrashInfo !== "function"
      ) {
        throw new Error("Lixeira indisponível.");
      }

      const info = await ArchiveStorage.getTrashInfo();

      setTrashInfo(info);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  function closeTrash() {
    if (lock.current) return;

    setTrashVisible(false);
    setConfirmEmpty(false);
    setMessage("");
  }

  async function processTrash(empty: boolean) {
    if (lock.current || !trashInfo?.count) return;

    lock.current = true;

    setBusy(true);
    setConfirmEmpty(false);
    setMessage("");

    try {
      if (!ArchiveStorage) {
        throw new Error("Lixeira indisponível.");
      }

      const result = empty
        ? await ArchiveStorage.emptyTrash()
        : await ArchiveStorage.restoreTrash();

      invalidateStorage();

      setTrashInfo(null);

      const info = await ArchiveStorage.getTrashInfo();

      setTrashInfo(info);

      if (result.failed > 0) {
        setMessage(
          `${result.succeeded} item(ns) ${
            empty ? "excluído(s)" : "restaurado(s)"
          }.\n\n` +
            `${result.failed} item(ns) não puderam ser ${
              empty ? "excluídos" : "restaurados"
            }.`,
        );
      } else {
        setMessage(
          empty
            ? "Lixeira esvaziada com sucesso."
            : "Todos os itens foram restaurados.",
        );
      }
    } catch (error) {
      setTrashInfo(null);

      setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  const actionsDisabled = busy || !trashInfo || trashInfo.count === 0;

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
        {/* APARÊNCIA */}
        <View style={styles.card}>
          <View style={styles.sectionHeader}>
            <Ionicons name="color-palette-outline" size={23} color={colors.accent} />
            <Text style={styles.sectionTitle}>Aparência</Text>
          </View>
          <Text style={styles.description}>Personalize o visual do Archive.</Text>
          <View style={styles.themeRow}>
            {(["light", "dark"] as const).map((item) => {
              const selected = mode === item;
              const foreground = selected
                ? (mode === "dark" ? "#041532" : "#FFFFFF")
                : colors.text;
              return (
                <Pressable
                  key={item}
                  onPress={() => void setTheme(item)}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  style={[styles.themeButton, selected && styles.themeSelected]}
                >
                  <Ionicons name={item === "light" ? "sunny-outline" : "moon-outline"} size={21} color={foreground} />
                  <Text style={[styles.themeLabel, { color: foreground }]}>
                    {item === "light" ? "Claro" : "Escuro"}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* INFORMAÇÕES DO APLICATIVO */}

        <View style={styles.card}>
          <View style={styles.appHeader}>
            <View style={styles.iconBox}>
              <Ionicons name="folder-open-outline" size={28} color={colors.accent} />
            </View>

            <View style={styles.appInfo}>
              <Text style={styles.cardTitle}>Archive</Text>

              <Text style={styles.version}>Versão {Constants.expoConfig?.version ?? "1.0.6"}</Text>
            </View>
          </View>

          <Text style={styles.description}>
            Seus arquivos organizados, do seu jeito.
          </Text>

          <View style={styles.divider} />

          <View style={styles.sectionHeader}>
            <Ionicons
              name="shield-checkmark-outline"
              size={21}
              color={colors.accent}
            />

            <Text style={styles.sectionTitle}>Acesso às pastas</Text>
          </View>

          <Text style={styles.description}>
            Autorize o acesso ao armazenamento para visualizar e gerenciar os
            arquivos do celular.
          </Text>

          <Text style={styles.description}>
            Na aba Arquivos, você também pode acessar pendrives e cartões de
            memória reconhecidos pelo Android.
          </Text>
        </View>

        {/* CARD INDEPENDENTE DA LIXEIRA */}

        <Pressable
          onPress={openTrash}
          accessibilityRole="button"
          style={({ pressed }) => [styles.trashCard, pressed && styles.pressed]}
        >
          <View style={styles.trashIconBox}>
            <Ionicons name="trash-outline" size={27} color={colors.accent} />
          </View>

          <View style={styles.trashCardInfo}>
            <Text style={styles.trashCardTitle}>Lixeira</Text>

            <Text style={styles.trashCardDescription}>
              Gerencie arquivos excluídos, recupere ou exclua permanentemente.
            </Text>
          </View>


        </Pressable>

        {/* DESENVOLVEDOR */}

        <View style={styles.developerCard}>
          <View style={styles.developerInfo}>
            <Text style={styles.developerLabel}>Desenvolvido por</Text>

            <Text style={styles.name}>José Correia Carvalho</Text>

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

      {/* MODAL DA LIXEIRA */}

      <Modal
        visible={trashVisible}
        transparent
        animationType="fade"
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={() => {
          if (confirmEmpty && !lock.current) {
            setConfirmEmpty(false);
          } else {
            closeTrash();
          }
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalIcon}>
              <Ionicons
                name={confirmEmpty ? "warning-outline" : "trash-outline"}
                size={34}
                color={confirmEmpty ? colors.danger : colors.accent}
              />
            </View>

            <Text style={styles.modalTitle}>
              {confirmEmpty ? "Esvaziar lixeira?" : "Lixeira"}
            </Text>

            {confirmEmpty ? (
              <>
                <Text style={styles.modalDescription}>
                  Todos os itens da lixeira serão excluídos permanentemente.
                </Text>

                <Text style={styles.warningText}>
                  Esta ação não pode ser desfeita.
                </Text>

                <Pressable
                  style={styles.deleteButton}
                  onPress={() => processTrash(true)}
                  disabled={busy}
                >
                  <Ionicons name="trash-outline" size={21} color={colors.danger} />

                  <Text style={styles.buttonText}>Excluir permanentemente</Text>
                </Pressable>

                <Pressable
                  style={styles.closeButton}
                  onPress={() => setConfirmEmpty(false)}
                  disabled={busy}
                >
                  <Text style={styles.buttonText}>Cancelar</Text>
                </Pressable>
              </>
            ) : (
              <>
                <Text style={styles.modalDescription}>
                  Gerencie os arquivos excluídos.
                </Text>

                <View style={styles.statsCard}>
                  <View style={styles.statItem}>
                    <Text style={styles.statLabel}>Itens na lixeira</Text>

                    <Text style={styles.statValue}>
                      {trashInfo?.count ?? "—"}
                    </Text>
                  </View>

                  <View style={styles.statDivider} />

                  <View style={styles.statItem}>
                    <Text style={styles.statLabel}>Espaço ocupado</Text>

                    <Text style={styles.statValue}>
                      {trashInfo ? formatBytes(trashInfo.totalBytes) : "—"}
                    </Text>
                  </View>
                </View>

                {busy && <ActivityIndicator size="small" color={colors.accent} />}

                {!busy && trashInfo?.count === 0 && (
                  <Text style={styles.modalDescription}>
                    Sua lixeira está vazia.
                  </Text>
                )}

                {!!message && <Text style={styles.message}>{message}</Text>}

                <Pressable
                  disabled={actionsDisabled}
                  onPress={() => processTrash(false)}
                  style={[
                    styles.restoreButton,
                    actionsDisabled && styles.disabled,
                  ]}
                >
                  <Ionicons name="refresh-outline" size={22} color={colors.accent} />

                  <Text style={styles.buttonText}>Restaurar todos</Text>
                </Pressable>

                <Pressable
                  disabled={actionsDisabled}
                  onPress={() => setConfirmEmpty(true)}
                  style={[
                    styles.deleteButton,
                    actionsDisabled && styles.disabled,
                  ]}
                >
                  <Ionicons name="trash-outline" size={21} color={colors.danger} />

                  <Text style={styles.buttonText}>Esvaziar lixeira</Text>
                </Pressable>

                <Pressable
                  disabled={busy}
                  onPress={closeTrash}
                  style={[styles.closeButton, busy && styles.disabled]}
                >
                  <Text style={styles.buttonText}>Fechar</Text>
                </Pressable>
              </>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const createStyles = (colors: ReturnType<typeof useArchiveTheme>["colors"], isDark: boolean) => StyleSheet.create({
  themeRow: { flexDirection: "row", gap: 10, marginTop: 7 },
  themeButton: {
    flex: 1, minHeight: 43, borderRadius: 13, borderWidth: isDark ? 1 : 1.5,
    borderColor: isDark ? colors.border : "#6595B8", backgroundColor: colors.iconBox,
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7,
  },
  themeSelected: { borderColor: colors.accent, backgroundColor: colors.accent },
  themeLabel: { fontFamily: "Poppins_500Medium", fontSize: 13 },

  container: {
    flex: 1,
    backgroundColor: "transparent",
  },

  header: {
    paddingTop: 220,
    paddingHorizontal: 20,
    paddingBottom: 8,
    alignItems: "center",
  },

  title: {
    color: colors.text,
    fontFamily: "Poppins_600SemiBold",
    fontSize: 25,
  },

  scroll: {
    flex: 1,
    marginBottom: 70,
  },

  content: {
    paddingHorizontal: 20,
    paddingTop: 42,
    paddingBottom: 5,
    gap: 12,
  },

  card: {
    backgroundColor: colors.card,
    borderWidth: isDark ? 1 : 1.5,
    borderColor: isDark ? colors.border : "#6595B8",
    borderRadius: 18,
    padding: 11,
    gap: 5,
  },

  appHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },

  iconBox: {
    width: 46,
    height: 46,
    borderRadius: 13,
    backgroundColor: colors.iconBox,
    alignItems: "center",
    justifyContent: "center",
  },

  appInfo: {
    justifyContent: "center",
  },

  cardTitle: {
    color: colors.text,
    fontFamily: "Poppins_600SemiBold",
    fontSize: 21,
  },

  version: {
    color: colors.secondaryText,
    fontFamily: "Poppins_500Medium",
    fontSize: 11,
  },

  description: {
    color: colors.secondaryText,
    fontFamily: "Poppins_400Regular",
    fontSize: 11.5,
    lineHeight: 17,
    textAlign: "center",
  },

  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },

  sectionTitle: {
    color: colors.text,
    fontFamily: "Poppins_600SemiBold",
    fontSize: 14,
  },

  divider: {
    height: 1,
    width: "100%",
    backgroundColor: colors.divider,
    marginVertical: 2,
  },

  trashCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.card,
    borderWidth: isDark ? 1 : 1.5,
    borderColor: isDark ? colors.border : "#6595B8",
    borderRadius: 18,
    padding: 11,
    gap: 10,
  },

  trashIconBox: {
    width: 46,
    height: 46,
    borderRadius: 13,
    backgroundColor: colors.iconBox,
    alignItems: "center",
    justifyContent: "center",
  },

  trashCardInfo: {
    flex: 1,
  },

  trashCardTitle: {
    color: colors.text,
    fontFamily: "Poppins_600SemiBold",
    fontSize: 16,
  },

  trashCardDescription: {
    color: colors.secondaryText,
    fontFamily: "Poppins_400Regular",
    fontSize: 11,
    lineHeight: 16,
  },

  pressed: {
    opacity: 0.75,
  },

  developerCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.card,
    borderWidth: isDark ? 1 : 1.5,
    borderColor: isDark ? colors.border : "#6595B8",
    borderRadius: 18,
    padding: 10,
    gap: 10,
  },

  developerInfo: {
    flex: 1,
    justifyContent: "center",
    alignItems: "flex-start",
  },

  developerLabel: {
    color: colors.secondaryText,
    fontFamily: "Poppins_400Regular",
    fontSize: 11,
    marginBottom: 3,
  },

  name: {
    color: colors.text,
    fontFamily: "Poppins_600SemiBold",
    fontSize: 16,
  },

 signature: {
  width: 125,
  height: 48,
  marginTop: 3,
  tintColor: isDark ? "#FFFFFF" : "#102B46",
},

  photo: {
    width: 85,
    height: 105,
    borderRadius: 15,
    borderWidth: 1.5,
    borderColor: colors.accent,
    resizeMode: "cover",
  },

  modalOverlay: {
    flex: 1,
    backgroundColor: "transparent",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },

  modalCard: {
    width: "100%",
    maxWidth: 400,
    backgroundColor: colors.modal,
    borderWidth: isDark ? 1 : 1.5,
    borderColor: isDark ? colors.border : "#6595B8",
    borderRadius: 18,
    padding: 18,
    marginTop: 138,
    gap: 5,
    alignItems: "center",
  },

  modalIcon: {
    width: 46,
    height: 46,
    borderRadius: 19,
    backgroundColor: colors.iconBox,
    justifyContent: "center",
    alignItems: "center",
  },

  modalTitle: {
    color: colors.modalText,
    fontFamily: "Poppins_600SemiBold",
    fontSize: 22,
    textAlign: "center",
  },

  modalDescription: {
    color: colors.secondaryText,
    fontFamily: "Poppins_400Regular",
    fontSize: 12,
    lineHeight: 19,
    textAlign: "center",
  },

  statsCard: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.card,
    borderWidth: isDark ? 1 : 1.5,
    borderColor: isDark ? colors.border : "#6595B8",
    borderRadius: 16,
    paddingVertical: 8,
    paddingHorizontal: 5,
  },

  statItem: {
    flex: 1,
    alignItems: "center",
    gap: 5,
  },

  statLabel: {
    color: colors.secondaryText,
    fontFamily: "Poppins_400Regular",
    fontSize: 10,
    textAlign: "center",
  },

  statValue: {
    color: colors.modalText,
    fontFamily: "Poppins_600SemiBold",
    fontSize: 19,
    textAlign: "center",
  },

  statDivider: {
    width: 1,
    height: 38,
    backgroundColor: colors.divider,
  },

  restoreButton: {
    width: "100%",
    minHeight: 38,
    borderRadius: 13,
    backgroundColor: colors.iconBox,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 9,
    paddingHorizontal: 8,
  },

  deleteButton: {
    width: "100%",
    minHeight: 38,
    borderRadius: 13,
    backgroundColor: "rgba(220, 38, 38, 0.08)",
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 8,
  },

  closeButton: {
    width: "100%",
    minHeight: 32,
    borderRadius: 13,
    justifyContent: "center",
    alignItems: "center",
  },

  buttonText: {
    color: colors.modalText,
    fontFamily: "Poppins_500Medium",
    fontSize: 13,
    textAlign: "center",
  },

  deleteText: {
    color: colors.danger,
    fontFamily: "Poppins_500Medium",
    fontSize: 13,
    textAlign: "center",
  },

  disabled: {
    opacity: 0.4,
  },

  warningText: {
    color: colors.danger,
    fontFamily: "Poppins_500Medium",
    fontSize: 12,
    textAlign: "center",
  },

  message: {
    color: colors.modalText,
    fontFamily: "Poppins_400Regular",
    fontSize: 12,
    lineHeight: 19,
    textAlign: "center",
  },
});
