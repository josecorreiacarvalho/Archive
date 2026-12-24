import { useCallback, useRef, useState } from "react";
import { useFocusEffect, useRouter } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import {
  ActivityIndicator,
  AppState,
  BackHandler,
  FlatList,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { File } from "expo-file-system";

import ArchiveStorage, {
  type StorageVolume,
} from "../../modules/archive-storage";
import { useArchiveTheme } from "../../lib/theme";
import {
  archiveItemExists,
  clearArchiveRecents,
  clearArchiveFavorites,
  loadArchiveHomeRecords,
  recordArchiveRecent,
  searchArchiveFiles,
  toggleArchiveFavorite,
  type ArchiveHomeItem,
} from "../../lib/archiveHome";

type Section = "storage" | "search" | "favorites" | "recents";

type DetectedVolume = StorageVolume & {
  removable?: boolean;
  readOnly?: boolean;
};

const cards = [
  {
    key: "storage",
    title: "Armazenamento",
    description: "Espaço utilizado e disponível",
    icon: "hardware-chip-outline",
  },
  {
    key: "search",
    title: "Pesquisar",
    description: "Encontre arquivos e pastas pelo nome",
    icon: "search-outline",
  },
  {
    key: "favorites",
    title: "Favoritos",
    description: "Acesse seus arquivos e pastas favoritos",
    icon: "star-outline",
  },
  {
    key: "recents",
    title: "Recentes",
    description: "Últimos arquivos e pastas acessados",
    icon: "time-outline",
  },
] as const;

function formatBytes(bytes: number) {
  if (!Number.isFinite(bytes) || bytes < 0) return "—";
  if (bytes === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const index = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1000)),
    units.length - 1,
  );
  return `${(bytes / Math.pow(1000, Math.max(0, index))).toLocaleString(
    "pt-BR",
    {
      maximumFractionDigits: 1,
    },
  )} ${units[Math.max(0, index)]}`;
}

export default function HomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useArchiveTheme();
  const styles = createStyles(colors, isDark);

  const [section, setSection] = useState<Section | null>(null);
  const [allowed, setAllowed] = useState(false);
  const [storage, setStorage] = useState<{
    totalBytes: number;
    freeBytes: number;
  } | null>(null);
  const [externalVolumes, setExternalVolumes] = useState<DetectedVolume[]>([]);
  const checkingVolumes = useRef(false);
  const [favorites, setFavorites] = useState<ArchiveHomeItem[]>([]);
  const [recents, setRecents] = useState<ArchiveHomeItem[]>([]);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<ArchiveHomeItem[]>([]);
  const [searched, setSearched] = useState(false);
  const [limited, setLimited] = useState(false);
  const [searching, setSearching] = useState(false);
  const [notice, setNotice] = useState("");
  const searchVersion = useRef(0);
  const opening = useRef(false);

  const reloadRecords = useCallback(async () => {
    const records = await loadArchiveHomeRecords();
    setFavorites(records.favorites);
    setRecents(records.recents);
  }, []);

  const reloadVolumes = useCallback(async () => {
    if (checkingVolumes.current) return;
    checkingVolumes.current = true;

    try {
      if (
        !ArchiveStorage ||
        !ArchiveStorage.hasAccess() ||
        typeof ArchiveStorage.getVolumes !== "function"
      ) {
        setExternalVolumes([]);
        return;
      }

      const volumes: DetectedVolume[] = await ArchiveStorage.getVolumes();
      setExternalVolumes(
        volumes.filter(
          (volume) =>
            volume.removable === true ||
            volume.name !== "Armazenamento interno",
        ),
      );
    } catch {
      setExternalVolumes([]);
    } finally {
      checkingVolumes.current = false;
    }
  }, []);

  const reloadHome = useCallback(async () => {
    try {
      if (!ArchiveStorage || !ArchiveStorage.hasAccess()) {
        setAllowed(false);
        setStorage(null);
        setExternalVolumes([]);
        setFavorites([]);
        setRecents([]);
        return;
      }

      setAllowed(true);
      const info = await ArchiveStorage.getStorageInfo();
      setStorage({ totalBytes: info.totalBytes, freeBytes: info.freeBytes });
      await reloadRecords();
      await reloadVolumes();
    } catch {
      setNotice("Não foi possível atualizar os dados do armazenamento.");
    }
  }, [reloadRecords, reloadVolumes]);

  useFocusEffect(
    useCallback(() => {
      void reloadHome();
      const sub = AppState.addEventListener("change", (state) => {
        if (state === "active") {
          void reloadHome();
          setResults((current) => current.filter(archiveItemExists));
        }
      });

      return () => {
        sub.remove();
        searchVersion.current++;
        setSearching(false);
      };
    }, [reloadHome]),
  );

  // Verifica a conexão e a remoção do pendrive apenas nesta tela.
  useFocusEffect(
    useCallback(() => {
      if (section !== "storage") return;
      void reloadVolumes();
      const timer = setInterval(() => void reloadVolumes(), 2000);
      return () => clearInterval(timer);
    }, [section, reloadVolumes]),
  );

  const closeSection = useCallback(() => {
    searchVersion.current++;
    setSearching(false);
    setSection(null);
    setNotice("");
    Keyboard.dismiss();
  }, []);

  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        if (!section) return false;
        closeSection();
        return true;
      });
      return () => sub.remove();
    }, [section, closeSection]),
  );

  function showSection(next: Section) {
    setNotice("");
    setSection(next);
    void reloadHome();
  }

  function authorize() {
    if (!ArchiveStorage) {
      setNotice("Abra o APK de desenvolvimento do Archive.");
      return;
    }

    try {
      ArchiveStorage.requestAccess();
    } catch {
      setNotice("Não foi possível solicitar acesso ao armazenamento.");
    }
  }

  async function runSearch() {
    const version = ++searchVersion.current;
    if (!query.trim()) {
      setNotice("Digite o nome do arquivo ou da pasta.");
      return;
    }

    setNotice("");
    setResults([]);
    setLimited(false);
    setSearched(false);
    setSearching(true);
    Keyboard.dismiss();

    try {
      const result = await searchArchiveFiles(
        query,
        () => searchVersion.current !== version,
      );

      if (searchVersion.current !== version) return;
      setResults(result.items);
      setLimited(result.limited);
      setSearched(true);
    } catch {
      if (searchVersion.current === version) {
        setNotice("Não foi possível pesquisar no armazenamento.");
      }
    } finally {
      if (searchVersion.current === version) setSearching(false);
    }
  }

  async function changeFavorite(item: ArchiveHomeItem) {
    try {
      if (!archiveItemExists(item)) {
        setNotice("Este item não está mais disponível.");
        setResults((current) => current.filter(archiveItemExists));
        await reloadRecords();
        return;
      }

      await toggleArchiveFavorite(item);
      await reloadRecords();
    } catch {
      setNotice("Não foi possível atualizar os favoritos.");
    }
  }

  async function openEntry(item: ArchiveHomeItem) {
    if (opening.current) return;
    opening.current = true;
    setNotice("");

    try {
      if (!archiveItemExists(item)) {
        setNotice("Este item não está mais disponível.");
        setResults((current) => current.filter(archiveItemExists));
        await reloadRecords();
        return;
      }

      // As pastas são abertas na tela Arquivos, com todas as ações existentes.
      // Para ZIP, abre a pasta correspondente para usar as opções de extração.
      if (item.folder || item.name.toLowerCase().endsWith(".zip")) {
        const folderUri = item.folder
          ? item.uri
          : new File(item.uri).parentDirectory.uri;
        await recordArchiveRecent(item).catch(() => {});
        router.push({
          pathname: "/archive",
          params: {
            category: "",
            folderUri,
            folderRequest: String(Date.now()),
          },
        });
        return;
      }

      if (!ArchiveStorage) throw new Error("Armazenamento indisponível.");
      const result = await ArchiveStorage.openFile(item.uri);

      if (result === "install_permission_required") {
        setNotice(
          "Autorize a instalação pelo Archive e toque no arquivo novamente.",
        );
      } else {
        await recordArchiveRecent(item).catch(() => {});
        await reloadRecords();
      }
    } catch (error) {
      setNotice(
        error instanceof Error
          ? error.message
          : "Não foi possível abrir o arquivo.",
      );
    } finally {
      opening.current = false;
    }
  }

  const selectedCard = cards.find((card) => card.key === section);
  const entries =
    section === "favorites"
      ? favorites
      : section === "recents"
        ? recents
        : results;

  const used = storage
    ? Math.max(0, storage.totalBytes - storage.freeBytes)
    : 0;
  const progress =
    storage && storage.totalBytes > 0
      ? Math.min(100, Math.max(0, (used / storage.totalBytes) * 100))
      : 0;
  const progressWidth = `${progress}%` as `${number}%`;

  return (
    <View style={styles.container}>
      <View
        style={[styles.header, { paddingTop: Math.max(205, insets.top + 150) }]}
      >
        <Text style={styles.title}>
          {selectedCard?.title ?? "Gerencie seus arquivos"}
        </Text>

        <Text style={styles.subtitle}>
          {selectedCard?.description ?? "Encontre e organize seus arquivos."}
        </Text>
      </View>

      {!section ? (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          scrollEnabled={false}
        >
          {cards.map((card) => (
            <Pressable
              key={card.key}
              style={({ pressed }) => [styles.card, pressed && styles.pressed]}
              onPress={() => showSection(card.key)}
              accessibilityRole="button"
            >
              <View style={styles.iconBox}>
                <Ionicons name={card.icon} size={30} color={colors.accent} />
              </View>

              <View style={styles.cardText}>
                <Text style={styles.cardTitle}>{card.title}</Text>
                <Text style={styles.cardDescription}>{card.description}</Text>
              </View>
            </Pressable>
          ))}
        </ScrollView>
      ) : (
        <View
          style={[
            styles.section,
            (section === "recents" || section === "favorites") && {
              paddingTop: 15,
              gap: 9,
              marginBottom: 70,
            },
          ]}
        >
          <View style={styles.toolbar}>
            <Pressable style={styles.toolbarButton} onPress={closeSection}>
              <Ionicons
                name="arrow-back-outline"
                size={21}
                color={colors.accent}
              />
              <Text style={styles.buttonText}>Voltar</Text>
            </Pressable>
            <Pressable
              style={styles.toolbarButton}
              onPress={() => void reloadHome()}
            >
              <Ionicons
                name="refresh-outline"
                size={21}
                color={colors.accent}
              />
              <Text style={styles.buttonText}>Atualizar</Text>
            </Pressable>
          </View>

          {!!notice && <Text style={styles.notice}>{notice}</Text>}

          {!allowed ? (
            <View style={styles.panel}>
              <Text style={styles.cardTitle}>Acesso ao armazenamento</Text>
              <Text style={styles.cardDescription}>
                Autorize o Archive para consultar os arquivos deste aparelho.
              </Text>
              <Pressable style={styles.action} onPress={authorize}>
                <Text style={styles.buttonText}>Autorizar</Text>
              </Pressable>
            </View>
          ) : section === "storage" ? (
            <ScrollView showsVerticalScrollIndicator={false}>
              <View style={styles.panel}>
                <View style={styles.storageHeading}>
                  <View style={styles.iconBox}>
                    <Ionicons
                      name="hardware-chip-outline"
                      size={30}
                      color={colors.accent}
                    />
                  </View>
                  <View style={styles.cardText}>
                    <Text style={styles.cardTitle}>Armazenamento interno</Text>
                    <Text style={styles.cardDescription}>
                      {storage
                        ? `${Math.round(progress)}% utilizado`
                        : "Consultando espaço..."}
                    </Text>
                  </View>
                </View>

                <View style={styles.progressTrack}>
                  <View
                    style={[styles.progressFill, { width: progressWidth }]}
                  />
                </View>

                <View style={styles.statRow}>
                  <Text style={styles.cardDescription}>Capacidade</Text>
                  <Text style={styles.statValue}>
                    {storage ? formatBytes(storage.totalBytes) : "—"}
                  </Text>
                </View>
                <View style={styles.statRow}>
                  <Text style={styles.cardDescription}>Utilizado</Text>
                  <Text style={styles.statValue}>
                    {storage ? formatBytes(used) : "—"}
                  </Text>
                </View>
                <View style={styles.statRow}>
                  <Text style={styles.cardDescription}>Disponível</Text>
                  <Text style={styles.statValue}>
                    {storage ? formatBytes(storage.freeBytes) : "—"}
                  </Text>
                </View>
              </View>

              {externalVolumes.map((volume) => (
                <Pressable
                  key={volume.uri}
                  style={[styles.panel, { marginTop: 12 }]}
                  onPress={() => {
                    router.push({
                      pathname: "/archive",
                      params: {
                        category: "",
                        folderUri: volume.uri,
                        folderRequest: String(Date.now()),
                      },
                    });
                  }}
                  accessibilityRole="button"
                >
                  <View style={styles.storageHeading}>
                    <View style={styles.iconBox}>
                      <Ionicons
                        name="hardware-chip-outline"
                        size={30}
                        color={colors.accent}
                      />
                    </View>
                    <View style={styles.cardText}>
                      <Text style={styles.cardTitle}>{volume.name}</Text>
                      <Text style={styles.cardDescription}>
                        {volume.readOnly
                          ? "Conectado · Somente leitura"
                          : "Armazenamento removível conectado"}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.buttonText}>Abrir armazenamento</Text>
                </Pressable>
              ))}
            </ScrollView>
          ) : (
            <>
              {section === "search" && (
                <>
                  <View style={styles.searchRow}>
                    <TextInput
                      style={styles.input}
                      placeholder="Nome do arquivo ou pasta"
                      placeholderTextColor={colors.secondaryText}
                      value={query}
                      onChangeText={(value) => {
                        searchVersion.current++;
                        setSearching(false);
                        setQuery(value);
                        setResults([]);
                        setSearched(false);
                        setLimited(false);
                      }}
                      autoCapitalize="none"
                      autoCorrect={false}
                      returnKeyType="search"
                      onSubmitEditing={() => void runSearch()}
                      accessibilityLabel="Pesquisar arquivos"
                    />
                    <Pressable
                      style={styles.searchButton}
                      onPress={() => void runSearch()}
                    >
                      <Ionicons
                        name="search-outline"
                        size={24}
                        color={colors.accent}
                      />
                    </Pressable>
                  </View>
                  {searching && (
                    <View style={styles.loadingRow}>
                      <ActivityIndicator color={colors.accent} />
                      <Text style={styles.cardDescription}>Pesquisando...</Text>
                    </View>
                  )}
                  {limited && (
                    <Text style={styles.notice}>
                      Até 200 resultados. Refine o nome para encontrar outros
                      arquivos.
                    </Text>
                  )}
                </>
              )}
              
              {section === "favorites" && favorites.length > 0 && (
                <Pressable
                  style={styles.action}
                  onPress={() => {
                    void clearArchiveFavorites()
                      .then(reloadRecords)
                      .catch(() => {
                        setNotice("Não foi possível limpar os favoritos.");
                      });
                  }}
                >
                  <Text style={styles.buttonText}>Limpar favoritos</Text>
                </Pressable>
              )}

              {section === "recents" && recents.length > 0 && (
                <Pressable
                  style={styles.action}
                  onPress={() => {
                    void clearArchiveRecents()
                      .then(reloadRecords)
                      .catch(() => {
                        setNotice("Não foi possível limpar os recentes.");
                      });
                  }}
                >
                  <Text style={styles.buttonText}>Limpar recentes</Text>
                </Pressable>
              )}

              <FlatList
                style={styles.list}
                data={entries}
                keyExtractor={(item) => item.uri}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={[
                  styles.results,
                  (section === "recents" || section === "favorites") && {
                    paddingBottom: 0,
                  },
                ]}
                ListEmptyComponent={
                  !searching ? (
                    <View style={styles.panel}>
                      <Text style={styles.emptyText}>
                        {section === "favorites"
                          ? "Toque na estrela de um resultado da pesquisa ou dos recentes para adicioná-lo aos favoritos."
                          : section === "recents"
                            ? "Os arquivos e pastas que você abrir aparecerão aqui."
                            : searched
                              ? "Nenhum arquivo ou pasta encontrado."
                              : "Digite um nome para pesquisar no armazenamento."}
                      </Text>
                    </View>
                  ) : undefined
                }
                renderItem={({ item }) => {
                  const favorite = favorites.some(
                    (entry) => entry.uri === item.uri,
                  );
                  return (
                    <View style={styles.resultCard}>
                      <Pressable
                        style={styles.resultContent}
                        onPress={() => void openEntry(item)}
                      >
                        <View style={styles.resultIcon}>
                          <Ionicons
                            name={
                              item.folder
                                ? "folder-outline"
                                : "document-outline"
                            }
                            size={25}
                            color={colors.accent}
                          />
                        </View>
                        <View style={styles.cardText}>
                          <Text style={styles.resultName} numberOfLines={1}>
                            {item.name}
                          </Text>
                          <Text
                            style={styles.cardDescription}
                            numberOfLines={1}
                          >
                            {item.folder ? "Pasta" : "Arquivo"}
                          </Text>
                        </View>
                      </Pressable>
                      <Pressable
                        style={styles.starButton}
                        onPress={() => void changeFavorite(item)}
                        accessibilityLabel={
                          favorite
                            ? "Remover dos favoritos"
                            : "Adicionar aos favoritos"
                        }
                      >
                        <Ionicons
                          name={favorite ? "star" : "star-outline"}
                          size={23}
                          color={colors.accent}
                        />
                      </Pressable>
                    </View>
                  );
                }}
              />
            </>
          )}
        </View>
      )}
    </View>
  );
}

const createStyles = (
  colors: ReturnType<typeof useArchiveTheme>["colors"],
  isDark: boolean,
) => {
  const border = isDark ? colors.border : "#6595B8";
  const borderWidth = isDark ? 1 : 1.5;

  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: "transparent",
    },
    header: {
      paddingHorizontal: 22,
      paddingBottom: 10,
      alignItems: "center",
      transform: [{ translateY: 9 }],
    },
    title: {
      fontFamily: "Poppins_600SemiBold",
      color: colors.text,
      fontSize: 23,
      textAlign: "center",
    },
    subtitle: {
      fontFamily: "Poppins_400Regular",
      color: colors.secondaryText,
      fontSize: 14,
      lineHeight: 21,
      textAlign: "center",
      marginTop: 8,
    },
    scroll: {
      flex: 1,
      marginBottom: 80,
    },
    content: {
      paddingHorizontal: 20,
      paddingTop: 10,
      paddingBottom: 12,
      gap: 14,
    },
    card: {
      height: 112,
      backgroundColor: colors.card,
      borderWidth,
      borderColor: border,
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
      backgroundColor: colors.iconBox,
      alignItems: "center",
      justifyContent: "center",
    },
    cardText: {
      flex: 1,
      minWidth: 0,
    },
    cardTitle: {
      fontFamily: "Poppins_600SemiBold",
      color: colors.text,
      fontSize: 18,
    },
    cardDescription: {
      fontFamily: "Poppins_400Regular",
      color: colors.secondaryText,
      fontSize: 13,
      lineHeight: 20,
      marginTop: 5,
    },
    section: {
      flex: 1,
      marginBottom: 80,
      paddingHorizontal: 20,
      paddingTop: 10,
      gap: 12,
    },
    toolbar: {
      flexDirection: "row",
      gap: 12,
    },
    toolbarButton: {
      flex: 1,
      minHeight: 44,
      backgroundColor: colors.card,
      borderWidth,
      borderColor: border,
      borderRadius: 12,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
    },
    buttonText: {
      fontFamily: "Poppins_500Medium",
      fontSize: 14,
      color: colors.text,
    },
    panel: {
      backgroundColor: colors.card,
      borderWidth,
      borderColor: border,
      borderRadius: 18,
      padding: 16,
      gap: 10,
    },
    action: {
      backgroundColor: colors.iconBox,
      borderRadius: 12,
      minHeight: 44,
      alignItems: "center",
      justifyContent: "center",
      padding: 10,
    },
    storageHeading: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
    },
    progressTrack: {
      height: 12,
      backgroundColor: colors.iconBox,
      borderRadius: 8,
      overflow: "hidden",
      marginVertical: 10,
    },
    progressFill: {
      height: "100%",
      backgroundColor: colors.accent,
      borderRadius: 8,
    },
    statRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      gap: 10,
    },
    statValue: {
      fontFamily: "Poppins_600SemiBold",
      color: colors.text,
      fontSize: 15,
    },
    searchRow: {
      flexDirection: "row",
      gap: 8,
    },
    input: {
      flex: 1,
      minHeight: 48,
      borderWidth,
      borderColor: border,
      borderRadius: 12,
      backgroundColor: colors.card,
      fontFamily: "Poppins_400Regular",
      color: colors.text,
      paddingHorizontal: 12,
      fontSize: 13,
    },
    searchButton: {
      width: 48,
      borderWidth,
      borderColor: border,
      borderRadius: 12,
      backgroundColor: colors.card,
      alignItems: "center",
      justifyContent: "center",
    },
    loadingRow: {
      flexDirection: "row",
      justifyContent: "center",
      alignItems: "center",
      gap: 8,
    },
    notice: {
      fontFamily: "Poppins_400Regular",
      color: colors.secondaryText,
      fontSize: 12,
      textAlign: "center",
    },
    list: {
      flex: 1,
    },
    results: {
      paddingBottom: 12,
      gap: 10,
    },
    resultCard: {
      height: 68,
      backgroundColor: colors.card,
      borderWidth,
      borderColor: border,
      borderRadius: 18,
      padding: 10,
      flexDirection: "row",
      gap: 4,
      alignItems: "center",
    },
    resultContent: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
    },
    resultIcon: {
      width: 42,
      height: 42,
      borderRadius: 13,
      backgroundColor: colors.iconBox,
      alignItems: "center",
      justifyContent: "center",
    },
    resultName: {
      fontFamily: "Poppins_500Medium",
      color: colors.text,
      fontSize: 14,
    },
    starButton: {
      width: 44,
      height: 44,
      alignItems: "center",
      justifyContent: "center",
    },
    emptyText: {
      fontFamily: "Poppins_400Regular",
      color: colors.secondaryText,
      fontSize: 14,
      textAlign: "center",
      lineHeight: 22,
    },
  });
};
