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

import ArchiveStorage, {
  type TrashInfo,
} from "../../modules/archive-storage";

import { invalidateStorage } from "./archive";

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
  const [trashVisible, setTrashVisible] = useState(false);

  const [trashInfo, setTrashInfo] =
    useState<TrashInfo | null>(null);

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
      setMessage(
        error instanceof Error
          ? error.message
          : String(error),
      );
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

      setMessage(
        error instanceof Error
          ? error.message
          : String(error),
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  const actionsDisabled =
    busy || !trashInfo || trashInfo.count === 0;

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
        {/* INFORMAÇÕES DO APLICATIVO */}

        <View style={styles.card}>
          <View style={styles.appHeader}>
            <View style={styles.iconBox}>
              <Ionicons
                name="folder-open-outline"
                size={28}
                color="#67E8F9"
              />
            </View>

            <View style={styles.appInfo}>
              <Text style={styles.cardTitle}>
                Archive
              </Text>

              <Text style={styles.version}>
                Versão 1.0.6
              </Text>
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
              color="#67E8F9"
            />

            <Text style={styles.sectionTitle}>
              Acesso às pastas
            </Text>
          </View>

          <Text style={styles.description}>
            Autorize o acesso ao armazenamento para
            visualizar e gerenciar os arquivos do celular.
          </Text>

          <Text style={styles.description}>
            Na aba Arquivos, você também pode acessar
            pendrives e cartões de memória reconhecidos
            pelo Android.
          </Text>
        </View>

        {/* CARD INDEPENDENTE DA LIXEIRA */}

        <Pressable
          onPress={openTrash}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.trashCard,
            pressed && styles.pressed,
          ]}
        >
          <View style={styles.trashIconBox}>
            <Ionicons
              name="trash-outline"
              size={27}
              color="#67E8F9"
            />
          </View>

          <View style={styles.trashCardInfo}>
            <Text style={styles.trashCardTitle}>
              Lixeira
            </Text>

            <Text style={styles.trashCardDescription}>
              Gerencie arquivos excluídos, recupere ou
              exclua permanentemente.
            </Text>
          </View>

          <Ionicons
            name="chevron-forward"
            size={21}
            color="#67E8F9"
          />
        </Pressable>

        {/* DESENVOLVEDOR */}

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
                name={
                  confirmEmpty
                    ? "warning-outline"
                    : "trash-outline"
                }
                size={34}
                color={
                  confirmEmpty ? "#FCA5A5" : "#67E8F9"
                }
              />
            </View>

            <Text style={styles.modalTitle}>
              {confirmEmpty
                ? "Esvaziar lixeira?"
                : "Lixeira"}
            </Text>

            {confirmEmpty ? (
              <>
                <Text style={styles.modalDescription}>
                  Todos os itens da lixeira serão excluídos
                  permanentemente.
                </Text>

                <Text style={styles.warningText}>
                  Esta ação não pode ser desfeita.
                </Text>

                <Pressable
                  style={styles.deleteButton}
                  onPress={() => processTrash(true)}
                  disabled={busy}
                >
                  <Ionicons
                    name="trash-outline"
                    size={21}
                    color="#FFFFFF"
                  />

                  <Text style={styles.buttonText}>
                    Excluir permanentemente
                  </Text>
                </Pressable>

                <Pressable
                  style={styles.closeButton}
                  onPress={() => setConfirmEmpty(false)}
                  disabled={busy}
                >
                  <Text style={styles.buttonText}>
                    Cancelar
                  </Text>
                </Pressable>
              </>
            ) : (
              <>
                <Text style={styles.modalDescription}>
                  Gerencie os arquivos excluídos.
                </Text>

                <View style={styles.statsCard}>
                  <View style={styles.statItem}>
                    <Text style={styles.statLabel}>
                      Itens na lixeira
                    </Text>

                    <Text style={styles.statValue}>
                      {trashInfo?.count ?? "—"}
                    </Text>
                  </View>

                  <View style={styles.statDivider} />

                  <View style={styles.statItem}>
                    <Text style={styles.statLabel}>
                      Espaço ocupado
                    </Text>

                    <Text style={styles.statValue}>
                      {trashInfo
                        ? formatBytes(trashInfo.totalBytes)
                        : "—"}
                    </Text>
                  </View>
                </View>

                {busy && (
                  <ActivityIndicator
                    size="small"
                    color="#67E8F9"
                  />
                )}

                {!busy && trashInfo?.count === 0 && (
                  <Text style={styles.modalDescription}>
                    Sua lixeira está vazia.
                  </Text>
                )}

                {!!message && (
                  <Text style={styles.message}>
                    {message}
                  </Text>
                )}

                <Pressable
                  disabled={actionsDisabled}
                  onPress={() => processTrash(false)}
                  style={[
                    styles.restoreButton,
                    actionsDisabled && styles.disabled,
                  ]}
                >
                  <Ionicons
                    name="refresh-outline"
                    size={22}
                    color="#67E8F9"
                  />

                  <Text style={styles.buttonText}>
                    Restaurar todos
                  </Text>
                </Pressable>

                <Pressable
                  disabled={actionsDisabled}
                  onPress={() => setConfirmEmpty(true)}
                  style={[
                    styles.deleteButton,
                    actionsDisabled && styles.disabled,
                  ]}
                >
                  <Ionicons
                    name="trash-outline"
                    size={21}
                    color="#FFFFFF"
                  />

                  <Text style={styles.buttonText}>
                    Esvaziar lixeira
                  </Text>
                </Pressable>

                <Pressable
                  disabled={busy}
                  onPress={closeTrash}
                  style={[
                    styles.closeButton,
                    busy && styles.disabled,
                  ]}
                >
                  <Text style={styles.buttonText}>
                    Fechar
                  </Text>
                </Pressable>
              </>
            )}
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
    paddingTop: 220,
    paddingHorizontal: 20,
    paddingBottom: 8,
    alignItems: "center",
  },

  title: {
    color: "#FFFFFF",
    fontFamily: "Poppins_600SemiBold",
    fontSize: 25,
  },

  scroll: {
    flex: 1,
    marginBottom: 70,
  },

content: {
  paddingHorizontal: 20,
  paddingTop: 39,
  paddingBottom: 5,
  gap: 12,
},

  card: {
    backgroundColor: "rgba(100, 170, 220, 0.25)",
    borderWidth: 1,
    borderColor: "rgba(125, 211, 252, 0.50)",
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
    backgroundColor: "rgba(125, 211, 252, 0.20)",
    alignItems: "center",
    justifyContent: "center",
  },

  appInfo: {
    justifyContent: "center",
  },

  cardTitle: {
    color: "#FFFFFF",
    fontFamily: "Poppins_600SemiBold",
    fontSize: 21,
  },

  version: {
    color: "#E0F2FE",
    fontFamily: "Poppins_500Medium",
    fontSize: 11,
  },

  description: {
    color: "#E0F2FE",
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
    color: "#FFFFFF",
    fontFamily: "Poppins_600SemiBold",
    fontSize: 14,
  },

  divider: {
    height: 1,
    width: "100%",
    backgroundColor: "rgba(125, 211, 252, 0.30)",
    marginVertical: 2,
  },

  trashCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(100, 170, 220, 0.25)",
    borderWidth: 1,
    borderColor: "rgba(125, 211, 252, 0.50)",
    borderRadius: 18,
    padding: 11,
    gap: 10,
  },

  trashIconBox: {
    width: 46,
    height: 46,
    borderRadius: 13,
    backgroundColor: "rgba(125, 211, 252, 0.20)",
    alignItems: "center",
    justifyContent: "center",
  },

  trashCardInfo: {
    flex: 1,
  },

  trashCardTitle: {
    color: "#FFFFFF",
    fontFamily: "Poppins_600SemiBold",
    fontSize: 16,
  },

  trashCardDescription: {
    color: "#E0F2FE",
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
    backgroundColor: "rgba(100, 170, 220, 0.25)",
    borderWidth: 1,
    borderColor: "rgba(125, 211, 252, 0.50)",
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
    color: "#E0F2FE",
    fontFamily: "Poppins_400Regular",
    fontSize: 11,
    marginBottom: 3,
  },

  name: {
    color: "#FFFFFF",
    fontFamily: "Poppins_600SemiBold",
    fontSize: 16,
  },

  signature: {
    width: 125,
    height: 48,
    marginTop: 3,
  },

  photo: {
    width: 85,
    height: 105,
    borderRadius: 15,
    borderWidth: 1.5,
    borderColor: "#67E8F9",
    resizeMode: "cover",
  },

  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 15, 30, 0.65)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },

  modalCard: {
    width: "100%",
    maxWidth: 400,
    backgroundColor: "#123450",
    borderWidth: 1,
    borderColor: "rgba(125, 211, 252, 0.65)",
    borderRadius: 24,
    padding: 20,
    gap: 12,
    alignItems: "center",
  },

  modalIcon: {
    width: 62,
    height: 62,
    borderRadius: 19,
    backgroundColor: "rgba(125, 211, 252, 0.15)",
    justifyContent: "center",
    alignItems: "center",
  },

  modalTitle: {
    color: "#FFFFFF",
    fontFamily: "Poppins_600SemiBold",
    fontSize: 22,
    textAlign: "center",
  },

  modalDescription: {
    color: "#E0F2FE",
    fontFamily: "Poppins_400Regular",
    fontSize: 12,
    lineHeight: 19,
    textAlign: "center",
  },

  statsCard: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(125, 211, 252, 0.12)",
    borderRadius: 16,
    paddingVertical: 15,
    paddingHorizontal: 5,
  },

  statItem: {
    flex: 1,
    alignItems: "center",
    gap: 5,
  },

  statLabel: {
    color: "#BAE6FD",
    fontFamily: "Poppins_400Regular",
    fontSize: 10,
    textAlign: "center",
  },

  statValue: {
    color: "#FFFFFF",
    fontFamily: "Poppins_600SemiBold",
    fontSize: 19,
    textAlign: "center",
  },

  statDivider: {
    width: 1,
    height: 38,
    backgroundColor: "rgba(125, 211, 252, 0.30)",
  },

  restoreButton: {
    width: "100%",
    minHeight: 46,
    borderRadius: 13,
    backgroundColor: "rgba(56, 189, 248, 0.22)",
    borderWidth: 1,
    borderColor: "rgba(125, 211, 252, 0.40)",
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 9,
    paddingHorizontal: 8,
  },

  deleteButton: {
    width: "100%",
    minHeight: 46,
    borderRadius: 13,
    backgroundColor: "#B83240",
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 8,
  },

  closeButton: {
    width: "100%",
    minHeight: 42,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: "rgba(125, 211, 252, 0.35)",
    justifyContent: "center",
    alignItems: "center",
  },

  buttonText: {
    color: "#FFFFFF",
    fontFamily: "Poppins_500Medium",
    fontSize: 13,
    textAlign: "center",
  },

  disabled: {
    opacity: 0.40,
  },

  warningText: {
    color: "#FCA5A5",
    fontFamily: "Poppins_500Medium",
    fontSize: 12,
    textAlign: "center",
  },

  message: {
    color: "#E0F2FE",
    fontFamily: "Poppins_400Regular",
    fontSize: 12,
    lineHeight: 19,
    textAlign: "center",
  },
});