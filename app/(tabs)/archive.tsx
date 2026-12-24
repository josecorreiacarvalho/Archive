import Ionicons from "@expo/vector-icons/Ionicons";
import { Directory, File, FileMode, Paths } from "expo-file-system";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import * as Sharing from "expo-sharing";
import { useCallback, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  FlatList,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import ArchiveStorage, {
  type StorageVolume,
} from "../../modules/archive-storage";

import { useArchiveTheme } from "../../lib/theme";
import { storageState } from "../../lib/storageRevision";
import { archiveItemExists, recordArchiveRecent } from "../../lib/archiveHome";

type Item = {
  uri: string;
  name: string;
  folder: boolean;
};
type FilesScreenProps = {
  screenTitle?: string;
  screenSubtitle?: string;
  storageKey?: string;
};
const extensions: Record<string, string[]> = {
  Fotos: ["jpg", "jpeg", "png", "webp", "gif", "heic", "heif", "bmp"],
  Vídeos: ["mp4", "mkv", "mov", "avi", "webm", "3gp", "m4v"],
  Músicas: ["mp3", "m4a", "aac", "wav", "ogg", "flac", "opus"],
  Documentos: [
    "pdf",
    "txt",
    "doc",
    "docx",
    "xls",
    "xlsx",
    "ppt",
    "pptx",
    "csv",
    "odt",
    "rtf",
    "epub",
  ],
};
async function createShareDirectory() {
  const directory = new Directory(Paths.cache, `archive-share-${Date.now()}`);
  await directory.create();
  return directory;
}

function splitFileName(name: string) {
  const dot = name.lastIndexOf(".");
  if (dot <= 0 || dot === name.length - 1) {
    return { baseName: name, extension: "" };
  }

  return {
    baseName: name.slice(0, dot),
    extension: name.slice(dot),
  };
}

export default function FilesScreen({
  screenTitle = "Arquivos",
  screenSubtitle = "Explore suas pastas",
}: FilesScreenProps) {
  const params = useLocalSearchParams<{
    category?: string | string[];
    folderUri?: string | string[];
    folderRequest?: string | string[];
  }>();
  const router = useRouter();
  const { colors, isDark } = useArchiveTheme();
  const styles = createStyles(colors, isDark);
  const alertStyles =
    screenTitle === "Downloads" ? downloadsAlerts : arquivosAlerts;
  const pickerRequest = ArchiveStorage?.getPickerRequest?.() ?? null;

  const pickerMode = pickerRequest !== null;

  const [pickerSelected, setPickerSelected] = useState<Item[]>([]);

  const pickerExtensions =
    pickerRequest?.type === "image"
      ? ["jpg", "jpeg", "png"]
      : pickerRequest?.type === "video"
        ? extensions["Vídeos"]
        : pickerRequest?.type === "audio"
          ? extensions["Músicas"]
          : pickerRequest
            ? [pickerRequest.type]
            : [];

  async function confirmPicker() {
    if (!ArchiveStorage || !pickerSelected.length) return;

    try {
      await ArchiveStorage.finishPicker(pickerSelected.map((item) => item.uri));
    } catch (error) {
      showMessage("pickerConfirm", errorText(error));
    }
  }

  async function cancelPicker() {
    try {
      await ArchiveStorage?.cancelPicker();
    } catch (error) {
      showMessage("pickerCancel", errorText(error));
    }
  }
  const requestedCategory = Array.isArray(params.category)
    ? params.category[0]
    : params.category;

  const activeCategory =
    screenTitle === "Arquivos" &&
    requestedCategory &&
    Object.prototype.hasOwnProperty.call(extensions, requestedCategory)
      ? requestedCategory
      : null;
  const requestedFolder =
    screenTitle === "Arquivos" && !activeCategory && !pickerMode
      ? Array.isArray(params.folderUri)
        ? params.folderUri[0]
        : params.folderUri
      : undefined;
  const folderRequest = Array.isArray(params.folderRequest)
    ? params.folderRequest[0]
    : params.folderRequest;
  const [volumes, setVolumes] = useState<StorageVolume[]>([]);
  const [volumeMenu, setVolumeMenu] = useState(false);
  const [volumeBusy, setVolumeBusy] = useState(false);
  const [activeVolume, setActiveVolume] = useState<StorageVolume | null>(null);
  const activeVolumeRef = useRef<StorageVolume | null>(null);
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [folderName, setFolderName] = useState("");
  const [folderError, setFolderError] = useState("");
  const [folderBusy, setFolderBusy] = useState(false);
  const [folderMenu, setFolderMenu] = useState(false);
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const opening = useRef(false);
  const [transferTarget, setTransferTarget] = useState<{
    item: Item;
    move: boolean;
  } | null>(null);
  const [transferPath, setTransferPath] = useState<Item[]>([]);
  const [transferFolders, setTransferFolders] = useState<Item[]>([]);
  const [transferBusy, setTransferBusy] = useState(false);
  const [transferError, setTransferError] = useState("");
  const [transferCreating, setTransferCreating] = useState(false);
  const [transferName, setTransferName] = useState("");
  const [zipTarget, setZipTarget] = useState<Item | null>(null);
  const [zipFolders, setZipFolders] = useState<Item[]>([]);
  const [zipPath, setZipPath] = useState<string[]>([]);
  const [selected, setSelected] = useState<Item | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [marked, setMarked] = useState<Item[]>([]);
  const [confirmMarked, setConfirmMarked] = useState(false);
  function toggleMarked(item: Item) {
    setMarked((previous) =>
      previous.some((entry) => entry.uri === item.uri)
        ? previous.filter((entry) => entry.uri !== item.uri)
        : [...previous, item],
    );
  }
  const [renaming, setRenaming] = useState(false);
  const [newName, setNewName] = useState("");
  const [path, setPath] = useState<Directory[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [messageKind, setMessageKind] = useState<AlertKind>("refreshError");
  const showMessage = useCallback((kind: AlertKind, text: string) => {
    setMessageKind(kind);
    setMessage(text);
  }, []);
  const lock = useRef(false);
  const pathRef = useRef<Directory[]>([]);
  const viewKey = useRef("");
  const [allowed, setAllowed] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const pageOffset = useRef(0);
  const permissionPending = useRef(false);
  const knownRevision = useRef(storageState.revision);
  const cache = useRef(
    new Map<
      string,
      { items: Item[]; paths: Directory[]; more: boolean; offset: number }
    >(),
  );
  const volumeAlertKind: AlertKind =
  volumes.some((volume) => volume.removable)
    ? "volumeExternal"
    : "volume";
  const selectedAlertKind: AlertKind = confirmDelete
    ? selected?.folder
      ? "deleteFolder"
      : "deleteFile"
    : renaming
      ? "rename"
      : selected?.folder
        ? "folder"
        : selected?.name.toLowerCase().endsWith(".zip")
          ? "zip"
          : selected?.name.toLowerCase().endsWith(".apk")
            ? "apk"
            : "file";
  const transferAlertKind: AlertKind = transferCreating
    ? transferTarget?.move
      ? "moveCreateFolder"
      : "copyCreateFolder"
    : transferTarget?.move
      ? "move"
      : "copy";

  const currentKey = `${screenTitle}:${activeCategory ?? "all"}:${requestedFolder ?? ""}:${requestedFolder ? (folderRequest ?? "") : ""}`;
  const categoryCacheKey = useCallback(
    (nextPath: Directory[]) =>
      activeCategory
        ? `${screenTitle}:${activeCategory}`
        : `${screenTitle}:${nextPath[nextPath.length - 1].uri}`,
    [screenTitle, activeCategory],
  );
  const load = useCallback(
    async (nextPath: Directory[]) => {
      if (!ArchiveStorage)
        throw new Error("Abra o APK de desenvolvimento do Archive.");
      let data: Item[];
      let more = false;
      let offset = 0;
      if (activeCategory) {
        if (typeof ArchiveStorage.findFilesPage !== "function") {
          throw new Error(
            "Esta atualização precisa do novo APK de desenvolvimento. A busca antiga foi desativada para evitar lentidão.",
          );
        }
        const page = await ArchiveStorage.findFilesPage(
          extensions[activeCategory],
          0,
          200,
        );
        data = page.items.filter(archiveItemExists);
        more = page.hasMore;
        offset = page.nextOffset;
      } else {
        data = await ArchiveStorage.listDirectory(
          nextPath[nextPath.length - 1].uri,
        );
        data.sort(
          (a, b) =>
            Number(b.folder) - Number(a.folder) ||
            a.name.localeCompare(b.name, "pt-BR"),
        );
      }
      setItems(data);
      setPath(nextPath);
      setHasMore(more);
      pageOffset.current = offset;
      pathRef.current = nextPath;
      cache.current.set(categoryCacheKey(nextPath), {
        items: data,
        paths: nextPath,
        more,
        offset,
      });
      if (cache.current.size > 16)
        cache.current.delete(cache.current.keys().next().value!);
    },
    [activeCategory, categoryCacheKey],
  );

  const refresh = useCallback(
    async (force = false) => {
      if (lock.current || opening.current) return;
      if (!ArchiveStorage || !ArchiveStorage.hasAccess()) {
        cache.current.clear();
        setAllowed(false);
        setItems([]);
        setPath([]);
        pathRef.current = [];
        return;
      }
      lock.current = true;
      setAllowed(true);
      if (knownRevision.current !== storageState.revision) {
        cache.current.clear();
        knownRevision.current = storageState.revision;
      }
      try {
        const info = await ArchiveStorage.getStorageInfo();
        const changedView = viewKey.current !== currentKey;
        if (changedView) {
          pathRef.current = [];

          viewKey.current = currentKey;
        }
        if (
          activeVolumeRef.current &&
          typeof ArchiveStorage.getVolumes === "function"
        ) {
          const connected = await ArchiveStorage.getVolumes();
          setVolumes(connected);
          if (
            !connected.some(
              (volume) => volume.uri === activeVolumeRef.current?.uri,
            )
          ) {
            activeVolumeRef.current = null;
            setActiveVolume(null);
            pathRef.current = [];
            cache.current.clear();
            showMessage(
              "storageDisconnected",
              "O armazenamento foi desconectado. Voltando ao armazenamento interno.",
            );
          }
        }
        const initialUri =
          screenTitle === "Downloads"
            ? info.downloadsUri
            : (activeVolumeRef.current?.uri ?? info.rootUri);
        let target = pathRef.current.length
          ? pathRef.current
          : [new Directory(initialUri)];

        // Atalhos do Início: abrir a pasta no gerenciador, com o caminho completo.
        if (changedView && requestedFolder) {
          let connected: StorageVolume[] = [];
          if (typeof ArchiveStorage.getVolumes === "function") {
            try {
              connected = await ArchiveStorage.getVolumes();
              setVolumes(connected);
            } catch {
              // O armazenamento interno continua disponível.
            }
          }

          const withoutSlash = (uri: string) => uri.replace(/\/+$/, "");
          const destination = withoutSlash(requestedFolder);
          const roots = [
            ...connected.map((volume) => ({
              uri: withoutSlash(volume.uri),
              volume,
            })),
            { uri: withoutSlash(info.rootUri), volume: null },
          ].sort((a, b) => b.uri.length - a.uri.length);
          const root = roots.find(
            (entry) =>
              destination === entry.uri ||
              destination.startsWith(entry.uri + "/"),
          );

          if (!root) {
            throw new Error("Esta pasta não está mais disponível.");
          }

          const segments = destination
            .slice(root.uri.length)
            .split("/")
            .filter(Boolean);
          target = [new Directory(root.uri)];
          let currentUri = root.uri;
          for (const segment of segments) {
            currentUri += "/" + segment;
            target.push(new Directory(currentUri));
          }
          activeVolumeRef.current = root.volume;
          setActiveVolume(root.volume);
        }

        const saved =
          !force && !changedView
            ? cache.current.get(categoryCacheKey(target))
            : undefined;
        if (saved) {
          setItems(saved.items);
          setPath(saved.paths);
          pathRef.current = saved.paths;
          setHasMore(saved.more);
          pageOffset.current = saved.offset;
          return;
        }
        setBusy(true);
        await load(target);
      } catch (error) {
        showMessage(
          "refreshError",
          error instanceof Error ? error.message : String(error),
        );
      } finally {
        lock.current = false;
        setBusy(false);
      }
    },
    [
      screenTitle,
      currentKey,
      requestedFolder,
      categoryCacheKey,
      load,
      showMessage,
    ],
  );

  useFocusEffect(
    useCallback(() => {
      void refresh(true);
      const subscription = AppState.addEventListener("change", (state) => {
        // Returning from the permission screen is the only automatic resume refresh.
        if (state === "active" && permissionPending.current) {
          permissionPending.current = false;
          void refresh(true);
        }
      });
      return () => {
        subscription.remove();
        setMarked([]);
        setConfirmMarked(false);
      };
    }, [refresh]),
  );

  function authorize() {
    if (!ArchiveStorage) {
      showMessage(
        "nativeUnavailable",
        "Abra o APK de desenvolvimento do Archive, sem usar o Expo Go.",
      );
      return;
    }
    try {
      permissionPending.current = true;
      ArchiveStorage.requestAccess();
    } catch (error) {
      permissionPending.current = false;
      showMessage(
        "permissionError",
        error instanceof Error ? error.message : String(error),
      );
    }
  }

  function goHome() {
    if (lock.current) return;

    router.setParams({ category: "" });
    router.navigate("/");
  }

  async function showVolumes() {
    if (!ArchiveStorage || lock.current || volumeBusy) return;
    if (typeof ArchiveStorage.getVolumes !== "function") {
      showMessage(
        "volumeUnavailable",
        "Para mostrar pendrive e cartão de memória, instale o APK com a atualização de armazenamentos.",
      );
      return;
    }
    setVolumeBusy(true);
    try {
      setVolumes(await ArchiveStorage.getVolumes());
      setVolumeMenu(true);
    } catch (error) {
      showMessage("volumeListError", errorText(error));
    } finally {
      setVolumeBusy(false);
    }
  }
  async function chooseVolume(volume: StorageVolume) {
    if (lock.current) return;
    setVolumeMenu(false);
    lock.current = true;
    setBusy(true);
    try {
      // Always read the selected root again: a removable drive may have changed.
      const nextPath = [new Directory(volume.uri)];
      await load(nextPath);
      activeVolumeRef.current = volume;
      setActiveVolume(volume);
    } catch (error) {
      showMessage("volumeChooseError", errorText(error));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function loadMore() {
    if (!activeCategory || !ArchiveStorage || lock.current || !hasMore) return;
    lock.current = true;
    setBusy(true);
    try {
      const page = await ArchiveStorage.findFilesPage(
        extensions[activeCategory],
        pageOffset.current,
        200,
      );
      const merged = [
        ...new Map(
          [...items, ...page.items]
            .filter(archiveItemExists)
            .map((item) => [item.uri, item]),
        ).values(),
      ];
      setItems(merged);
      setHasMore(page.hasMore);
      pageOffset.current = page.nextOffset;
      cache.current.set(categoryCacheKey(path), {
        items: merged,
        paths: path,
        more: page.hasMore,
        offset: page.nextOffset,
      });
    } catch (error) {
      showMessage(
        "loadMoreError",
        error instanceof Error ? error.message : String(error),
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  async function navigate(nextPath: Directory[]) {
    if (lock.current) return false;
    lock.current = true;
    setBusy(true);
    try {
      const saved = cache.current.get(categoryCacheKey(nextPath));
      if (saved) {
        setItems(saved.items);
        setPath(saved.paths);
        pathRef.current = saved.paths;
        setHasMore(saved.more);
        pageOffset.current = saved.offset;
      } else await load(nextPath);
      return true;
    } catch {
      showMessage("navigateError", "Não foi possível ler esta pasta.");
      return false;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function openItem(item: Item) {
    if (opening.current || lock.current || message !== null) return;
    if (item.folder) {
      const opened = await navigate([...path, new Directory(item.uri)]);
      if (opened && !pickerMode) {
        void recordArchiveRecent(item).catch(() => {});
      }
      return;
    }
    const extension = item.name.split(".").pop()?.toLowerCase() ?? "";
    if (extension === "zip") {
      setSelected(item);
      if (!pickerMode) void recordArchiveRecent(item).catch(() => {});
      return;
    }
    if (extensions.Fotos.includes(extension)) {
      setPhotoUri(item.uri);
      if (!pickerMode) void recordArchiveRecent(item).catch(() => {});
      return;
    }
    opening.current = true;
    lock.current = true;
    try {
      if (!ArchiveStorage || typeof ArchiveStorage.openFile !== "function") {
        throw new Error("Instale o APK atualizado para abrir os arquivos.");
      }
      const result = await ArchiveStorage.openFile(item.uri);
      if (result === "opened" && !pickerMode) {
        void recordArchiveRecent(item).catch(() => {});
      }
      if (result === "install_permission_required") {
        showMessage(
          "installPermission",
          "Ative ‘Permitir desta fonte’ para o Archive nas configurações que foram abertas. Depois volte e toque novamente no APK para instalar.",
        );
      }
    } catch (error) {
      showMessage(
        "openError",
        "Não foi possível abrir o arquivo.\n\n" +
          (error instanceof Error ? error.message : String(error)),
      );
    } finally {
      opening.current = false;
      lock.current = false;
    }
  }
  async function createFolder() {
    if (!ArchiveStorage || lock.current || !path.length || activeCategory)
      return;
    const name = folderName.trim();
    if (
      !name ||
      name === "." ||
      name === ".." ||
      /[\\/<>:"|?*\u0000-\u001f]/.test(name)
    ) {
      setFolderError(
        "Digite um nome válido, sem barras ou caracteres especiais.",
      );
      return;
    }
    lock.current = true;
    setFolderBusy(true);
    setFolderError("");
    let created = false;
    try {
      if (typeof ArchiveStorage.createDirectory !== "function")
        throw new Error("Instale o APK atualizado para criar pastas.");
      await ArchiveStorage.createDirectory(path[path.length - 1].uri, name);
      created = true;
      cache.current.clear();
      storageState.revision++;
      Keyboard.dismiss();
      setCreatingFolder(false);
      setFolderName("");

      await load(path);
    } catch (error) {
      if (created)
        showMessage(
          "folderRefreshError",
          "Pasta criada, mas não foi possível atualizar a lista. Toque em Atualizar.",
        );
      else setFolderError(errorText(error));
    } finally {
      lock.current = false;
      setFolderBusy(false);
    }
  }
  async function deleteSelected() {
    if (!selected || lock.current) return;

    lock.current = true;
    setBusy(true);

    const item = selected;

    setSelected(null);
    setConfirmDelete(false);

    try {
      if (!ArchiveStorage || typeof ArchiveStorage.moveToTrash !== "function") {
        throw new Error("Lixeira indisponível.");
      }
      await ArchiveStorage.moveToTrash(item.uri);
    } catch (error) {
      showMessage(
        "deleteError",
        "Não foi possível mover o item para a lixeira.\n\n" + errorText(error),
      );
    } finally {
      cache.current.clear();
      storageState.revision++;

      try {
        await load(path);
      } catch {
        showMessage(
          "deleteRefreshError",
          "Não foi possível atualizar a lista. Toque em Atualizar.",
        );
      } finally {
        lock.current = false;
        setBusy(false);
      }
    }
  }
  async function deleteMarked() {
    if (!marked.length || lock.current) return;
    lock.current = true;
    setBusy(true);
    setConfirmMarked(false);
    const targets = [...marked];
    setMarked([]);
    const failures: string[] = [];
    for (const item of targets) {
      try {
        if (
          !ArchiveStorage ||
          typeof ArchiveStorage.moveToTrash !== "function"
        ) {
          throw new Error("Lixeira indisponível.");
        }
        await ArchiveStorage.moveToTrash(item.uri);
      } catch {
        failures.push(item.name);
      }
    }
    cache.current.clear();
    storageState.revision++;
    let refreshFailed = false;
    try {
      await load(path);
    } catch {
      refreshFailed = true;
    } finally {
      lock.current = false;
      setBusy(false);
    }
    if (failures.length || refreshFailed) {
      showMessage(
        "markedError",
        [
          failures.length
            ? `Não foi possível mover ${failures.length} item(ns) para a lixeira: ${failures.join(", ")}.`
            : "",
          refreshFailed
            ? "Não foi possível atualizar a lista. Toque em Atualizar."
            : "",
        ]
          .filter(Boolean)
          .join("\n\n"),
      );
    }
  }
  function closeMenu() {
    Keyboard.dismiss();
    setSelected(null);
    setConfirmDelete(false);
    setRenaming(false);
  }
  function errorText(error: unknown) {
    return error instanceof Error ? error.message : String(error);
  }
  async function copyBlocks(source: File, destination: File) {
    const input = source.open(FileMode.ReadOnly);
    try {
      const output = destination.open(FileMode.WriteOnly);
      try {
        const total = input.size;
        if (total === null) throw new Error("Tamanho do arquivo indisponível.");
        let copied = 0;
        while (copied < total) {
          const chunk = await input.readBytes(
            Math.min(1024 * 1024, total - copied),
          );
          if (!chunk.length) throw new Error("A leitura foi interrompida.");
          await output.writeBytes(chunk);
          copied += chunk.length;
        }
      } finally {
        output.close();
      }
    } finally {
      input.close();
    }
  }
  async function renameSelected() {
    if (!selected || lock.current) return;
    const baseName = newName.trim();
    const { extension } = splitFileName(selected.name);
    if (
      !baseName ||
      baseName === "." ||
      baseName === ".." ||
      /[\\/<>:"|?*\u0000-\u001f]/.test(baseName)
    ) {
      closeMenu();
      showMessage(
        "invalidName",
        "Nome inválido. Não use barras ou caracteres especiais.",
      );
      return;
    }
    const item = selected;
    const name = baseName + extension;
    closeMenu();
    if (name === item.name) return;
    lock.current = true;
    setBusy(true);
    try {
      const siblings = await ArchiveStorage!.listDirectory(
        new File(item.uri).parentDirectory.uri,
      );
      if (
        siblings.some(
          (entry) => entry.name.toLowerCase() === name.toLowerCase(),
        )
      ) {
        throw new Error(
          "Já existe um arquivo com esse nome. Escolha outro nome.",
        );
      }
      await new File(item.uri).rename(name);
      cache.current.clear();
      storageState.revision++;
      await load(path);
    } catch (error) {
      showMessage("renameError", errorText(error));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function readTransferFolders(next: Item[]) {
    if (!ArchiveStorage) throw new Error("Armazenamento indisponível.");
    const folders: Item[] = next.length
      ? (await ArchiveStorage.listDirectory(next[next.length - 1].uri)).filter(
          (entry) => entry.folder,
        )
      : (await ArchiveStorage.getVolumes())
          .filter((volume) => !volume.readOnly)
          .map((volume) => ({
            uri: volume.uri,
            name: volume.name,
            folder: true,
          }));
    setTransferFolders(
      folders.sort((a, b) => a.name.localeCompare(b.name, "pt-BR")),
    );
    setTransferPath(next);
  }

  async function browseTransfer(next: Item[]) {
    if (lock.current) return;
    lock.current = true;
    setTransferBusy(true);
    setTransferError("");
    setTransferCreating(false);
    try {
      await readTransferFolders(next);
    } catch (error) {
      setTransferError(errorText(error));
    } finally {
      lock.current = false;
      setTransferBusy(false);
    }
  }

  function transferSelected(move: boolean) {
    if (!selected || selected.folder || lock.current) return;
    setTransferTarget({ item: selected, move });
    setTransferPath([]);
    setTransferFolders([]);
    closeMenu();
    void browseTransfer([]);
  }

  async function createTransferFolder() {
    if (!ArchiveStorage || lock.current || !transferPath.length) return;
    const name = transferName.trim();
    if (
      !name ||
      name === "." ||
      name === ".." ||
      /[\\/<>:"|?*\u0000-\u001f]/.test(name)
    ) {
      setTransferError("Digite um nome válido para a pasta.");
      return;
    }
    lock.current = true;
    setTransferBusy(true);
    setTransferError("");
    try {
      await ArchiveStorage.createDirectory(
        transferPath[transferPath.length - 1].uri,
        name,
      );
      cache.current.clear();
      storageState.revision++;
      Keyboard.dismiss();
      setTransferCreating(false);
      setTransferName("");
      const parent = transferPath[transferPath.length - 1];
      const children = await ArchiveStorage.listDirectory(parent.uri);
      const createdFolder = children.find(
        (entry) => entry.folder && entry.name === name,
      );
      if (!createdFolder) {
        await readTransferFolders(transferPath);
        throw new Error("Pasta criada. Selecione a nova pasta na lista.");
      }
      await readTransferFolders([...transferPath, createdFolder]);
    } catch (error) {
      setTransferError(errorText(error));
    } finally {
      lock.current = false;
      setTransferBusy(false);
    }
  }

  async function confirmTransfer() {
    if (
      !ArchiveStorage ||
      !transferTarget ||
      !transferPath.length ||
      lock.current
    )
      return;
    const { item, move } = transferTarget;
    const destinationUri = transferPath[transferPath.length - 1].uri;
    lock.current = true;
    setTransferBusy(true);
    setTransferError("");
    try {
      const transfer = await ArchiveStorage.transferFile(
        item.uri,
        destinationUri,
        move,
      );
      let result = move
        ? transfer.moved
          ? "Arquivo movido para a pasta escolhida."
          : "A cópia foi salva, mas não foi possível apagar o original. Os dois arquivos foram mantidos."
        : "Arquivo copiado para a pasta escolhida.";
      cache.current.clear();
      storageState.revision++;
      setTransferTarget(null);
      try {
        await load(path);
      } catch {
        result += " Não foi possível atualizar a lista. Toque em Atualizar.";
      }
      showMessage("transferResult", result);
    } catch (error) {
      setTransferError(errorText(error));
    } finally {
      lock.current = false;
      setTransferBusy(false);
    }
  }

  async function extractZip(
    item: Item,
    destination: string | null,
    newFolder: boolean,
  ) {
    if (!ArchiveStorage || lock.current) return;
    closeMenu();
    setZipTarget(null);
    lock.current = true;
    setBusy(true);
    try {
      await ArchiveStorage.extractZip(item.uri, destination, newFolder);
      cache.current.clear();
      storageState.revision++;
      await load(path);
      showMessage("extractSuccess", "Arquivos extraídos com sucesso.");
    } catch (error) {
      showMessage("extractError", errorText(error));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  async function browseZip(item: Item, next: string[]) {
    if (!ArchiveStorage || lock.current) return;
    lock.current = true;
    try {
      const folders = next.length
        ? (await ArchiveStorage.listDirectory(next[next.length - 1])).filter(
            (entry) => entry.folder,
          )
        : (await ArchiveStorage.getVolumes())
            .filter((volume) => !volume.readOnly)
            .map((volume) => ({
              uri: volume.uri,
              name: volume.name,
              folder: true,
            }));
      setZipFolders(folders);
      setZipPath(next);
      closeMenu();
      setZipTarget(item);
    } catch (error) {
      setZipTarget(null);
      closeMenu();
      showMessage("zipBrowseError", errorText(error));
    } finally {
      lock.current = false;
    }
  }

  async function shareSelected() {
    if (!selected || lock.current) return;
    const item = selected;
    closeMenu();
    lock.current = true;
    setBusy(true);
    let temporary: Directory | null = null;
    try {
      if (!(await Sharing.isAvailableAsync())) {
        throw new Error("Compartilhamento indisponível neste aparelho.");
      }
      temporary = await createShareDirectory();
      const source = new File(item.uri);
      const destination = new File(temporary, item.name);
      await destination.create();
      await copyBlocks(source, destination);
      await Sharing.shareAsync(destination.uri, {
        mimeType: source.type || "application/octet-stream",
        dialogTitle: "Compartilhar arquivo",
      });
    } catch (error) {
      showMessage("shareError", errorText(error));
    } finally {
      // Leave the temporary copy available for the receiving app.
      // Android can reclaim the cache later; the original is never changed.
      lock.current = false;
      setBusy(false);
    }
  }
  const filtered = useMemo(
    () =>
      items.filter((item) => {
        const extension = item.name.split(".").pop()?.toLowerCase() ?? "";
        const matchesCategory =
          !activeCategory ||
          item.folder ||
          extensions[activeCategory].includes(extension);
        const matchesPicker =
          !pickerMode || item.folder || pickerExtensions.includes(extension);

        return matchesCategory && matchesPicker;
      }),
    [items, activeCategory, pickerMode, pickerExtensions],
  );
  return (
    <View style={[styles.container, pickerMode && { paddingBottom: 20 }]}>
      <View style={styles.header}>
        <Text style={styles.title}>
          {pickerMode
            ? {
                audio: pickerRequest?.multiple
                  ? "Selecionar áudios"
                  : "Selecionar áudio",
                video: pickerRequest?.multiple
                  ? "Selecionar vídeos"
                  : "Selecionar vídeo",
                image: pickerRequest?.multiple
                  ? "Selecionar imagens"
                  : "Selecionar imagem",
                pdf: pickerRequest?.multiple
                  ? "Selecionar PDFs"
                  : "Selecionar PDF",
                txt: "Selecionar TXT",
                doc: "Selecionar Word",
                docx: "Selecionar Word",
                xls: "Selecionar Excel",
                xlsx: "Selecionar Excel",
                ppt: "Selecionar PowerPoint",
                pptx: "Selecionar PowerPoint",
              }[pickerRequest!.type]
            : (activeCategory ?? screenTitle)}
        </Text>

        <Text style={styles.subtitle}>
          {activeCategory
            ? "Arquivos desta categoria no celular"
            : screenSubtitle}
        </Text>
      </View>

      {pickerMode && (
        <View style={[styles.toolbar, { marginBottom: 12 }]}>
          <Pressable
            style={[styles.screenButton, styles.equalButton]}
            onPress={cancelPicker}
          >
            <Ionicons name="close-outline" size={22} color={colors.accent} />
            <Text style={styles.screenButtonText}>Cancelar</Text>
          </Pressable>

          <Pressable
            style={[
              styles.button,
              styles.equalButton,
              {
                backgroundColor: "rgba(22,163,74,0.25)",
                opacity: pickerSelected.length ? 1 : 0.4,
              },
            ]}
            disabled={!pickerSelected.length || busy}
            onPress={confirmPicker}
          >
            <Ionicons
              name="checkmark-circle-outline"
              size={22}
              color={colors.accent}
            />

            <Text style={styles.screenButtonText}>
              Confirmar ({pickerSelected.length})
            </Text>
          </Pressable>
        </View>
      )}

      {marked.length > 0 && !pickerMode ? (
        <View style={styles.toolbar}>
          <Pressable
            style={styles.back}
            onPress={() => setMarked([])}
            accessibilityLabel="Cancelar seleção"
          >
            <Ionicons name="close-outline" size={24} color={colors.accent} />
          </Pressable>
          <Text style={[styles.screenButtonText, { flex: 1 }]}>
            {marked.length} selecionado(s)
          </Text>
          <Pressable
            style={styles.back}
            onPress={() => setConfirmMarked(true)}
            disabled={busy}
            accessibilityLabel="Excluir selecionados"
          >
            <Ionicons
              name="trash-outline"
              size={24}
              color={isDark ? "#FCA5A5" : "#B91C1C"}
            />
          </Pressable>
        </View>
      ) : (
        <View
          style={[
            styles.toolbar,
            screenTitle === "Arquivos" && !activeCategory && { gap: 8 },
          ]}
        >
          {screenTitle === "Arquivos" && !activeCategory && !marked.length && (
            <Pressable
              style={styles.storageButton}
              onPress={showVolumes}
              disabled={busy || volumeBusy}
              accessibilityRole="button"
              accessibilityLabel="Escolher armazenamento"
            >
              <Ionicons name="server-outline" size={16} color={colors.accent} />
              <Text
                style={[styles.screenButtonText, { flex: 1, fontSize: 11 }]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
              >
                {volumeBusy
                  ? "Procurando armazenamentos..."
                  : (activeVolume?.name ?? "Armazenamento interno")}
              </Text>
              <Ionicons
                name="chevron-down"
                size={16}
                color={colors.secondaryText}
              />
            </Pressable>
          )}
          {activeCategory && (
            <Pressable
              style={[styles.screenButton, styles.equalButton]}
              onPress={goHome}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel="Voltar ao Início"
            >
              <Ionicons name="arrow-back" size={21} color={colors.accent} />
              <Text style={styles.screenButtonText} numberOfLines={1}>
                Voltar
              </Text>
            </Pressable>
          )}
          <Pressable
            style={
              screenTitle === "Arquivos" && !activeCategory
                ? styles.compactButton
                : [styles.screenButton, activeCategory && styles.equalButton]
            }
            accessibilityLabel={allowed ? "Atualizar" : "Autorizar"}
            onPress={allowed ? () => refresh(true) : authorize}
            disabled={busy}
          >
            <Ionicons
              name={allowed ? "refresh-outline" : "shield-checkmark-outline"}
              size={21}
              color={colors.accent}
            />
            {(screenTitle !== "Arquivos" || activeCategory) && (
              <Text style={styles.screenButtonText}>
                {allowed ? "Atualizar" : "Autorizar"}
              </Text>
            )}
          </Pressable>
          {!pickerMode && allowed && path.length > 0 && !activeCategory && (
            <Pressable
              style={
                screenTitle === "Arquivos" ? styles.compactButton : styles.back
              }
              onPress={() => setFolderMenu(true)}
              disabled={busy}
              accessibilityLabel="Opções da pasta"
            >
              <Ionicons
                name="ellipsis-vertical"
                size={24}
                color={colors.accent}
              />
            </Pressable>
          )}
          {path.length > 1 && !activeCategory && (
            <Pressable
              style={
                screenTitle === "Arquivos" ? styles.compactButton : styles.back
              }
              onPress={() => navigate(path.slice(0, -1))}
              disabled={busy}
              accessibilityLabel="Voltar"
            >
              <Ionicons name="arrow-back" size={24} color={colors.accent} />
            </Pressable>
          )}
        </View>
      )}

      {path.length > 0 && (
        <View style={styles.pathArea}>
          <Text style={styles.path} numberOfLines={2}>
            {activeCategory
              ? "Armazenamento interno · " + activeCategory
              : [
                  screenTitle === "Downloads"
                    ? "Downloads"
                    : (activeVolume?.name ?? "Armazenamento interno"),
                  ...path.slice(1).map((folder) => folder.name),
                ].join(" / ")}
          </Text>
        </View>
      )}

      {busy ? (
        <ActivityIndicator
          size="large"
          color={colors.accent}
          style={{ marginTop: 30 }}
        />
      ) : (
        <FlatList
          data={filtered}
          extraData={marked}
          style={styles.scroll}
          keyExtractor={(item) => item.uri}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          initialNumToRender={12}
          maxToRenderPerBatch={10}
          windowSize={5}
          keyboardShouldPersistTaps="handled"
          ListFooterComponent={
            hasMore ? (
              <Pressable
                style={styles.screenButton}
                onPress={loadMore}
                disabled={busy}
              >
                <Text style={styles.screenButtonText}>
                  Carregar mais arquivos
                </Text>
              </Pressable>
            ) : undefined
          }
          ListEmptyComponent={
            <View style={styles.empty}>
              <Ionicons
                name="folder-open-outline"
                size={42}
                color={colors.accent}
              />

              <Text style={styles.screenEmptyText}>
                {path.length === 0
                  ? "Autorize o armazenamento para visualizar os arquivos do celular."
                  : activeCategory
                    ? "Nenhum arquivo desta categoria nesta pasta."
                    : "Esta pasta está vazia."}
              </Text>
            </View>
          }
          renderItem={({ item }) => (
            <View
              style={[
                styles.row,
                !pickerMode &&
                  marked.some((entry) => entry.uri === item.uri) && {
                    borderColor: isDark ? "#4ADE80" : "#15803D",
                    backgroundColor: "rgba(22,163,74,0.25)",
                  },
                pickerMode &&
                  pickerSelected.some((entry) => entry.uri === item.uri) && {
                    borderColor: isDark ? "#4ADE80" : "#15803D",
                    backgroundColor: "rgba(22, 163, 74, 0.25)",
                  },
              ]}
            >
              <Pressable
                style={styles.itemContent}
                onLongPress={
                  !pickerMode && allowed ? () => toggleMarked(item) : undefined
                }
                delayLongPress={350}
                onPress={() => {
                  if (!pickerMode && marked.length) {
                    toggleMarked(item);
                    return;
                  }
                  if (!pickerMode || item.folder) {
                    void openItem(item);
                    return;
                  }

                  setPickerSelected((previous) => {
                    const exists = previous.some(
                      (entry) => entry.uri === item.uri,
                    );

                    if (exists) {
                      return previous.filter((entry) => entry.uri !== item.uri);
                    }

                    return pickerRequest?.multiple
                      ? [...previous, item]
                      : [item];
                  });
                }}
                disabled={busy}
                accessibilityRole="button"
              >
                <View style={styles.fileIconBox}>
                  <Ionicons
                    name={item.folder ? "folder-outline" : "document-outline"}
                    size={28}
                    color={colors.accent}
                  />
                </View>

                <Text
                  style={styles.fileName}
                  numberOfLines={1}
                  ellipsizeMode="tail"
                >
                  {item.name}
                </Text>
              </Pressable>

              {!pickerMode &&
                marked.length > 0 &&
                marked.some((entry) => entry.uri === item.uri) && (
                  <View pointerEvents="none" style={styles.moreButton}>
                    <Ionicons
                      name="checkmark-circle"
                      size={24}
                      color={isDark ? "#4ADE80" : "#15803D"}
                    />
                  </View>
                )}
              {!pickerMode && !marked.length && (
                <Pressable
                  onPress={() => {
                    setConfirmDelete(false);
                    setRenaming(false);
                    setSelected(item);
                  }}
                  disabled={busy}
                  style={styles.moreButton}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={`Opções de ${item.name}`}
                >
                  <Ionicons
                    name="ellipsis-vertical"
                    size={22}
                    color={colors.secondaryText}
                  />
                </Pressable>
              )}
            </View>
          )}
        />
      )}

      <Modal
        visible={confirmMarked}
        transparent
        animationType="fade"
        onRequestClose={() => setConfirmMarked(false)}
      >
        <View style={styles.overlay}>
          <View style={[styles.alert, alertStyles["marked"].card]}>
            <Text style={styles.alertTitle}>
              Excluir {marked.length} item(ns)?
            </Text>
            <Text style={styles.emptyText}>
              Os itens selecionados serão movidos para a lixeira. Você poderá
              restaurá-los nos Ajustes do Archive.
            </Text>
            <Pressable
              style={[
                styles.button,
                alertStyles["marked"].button,
                {
                  backgroundColor: isDark ? "#7F1D1D" : "#FECACA",
                  marginTop: 20,
                },
              ]}
              onPress={deleteMarked}
            >
              <Text style={styles.buttonText}>Mover para a lixeira</Text>
            </Pressable>
            <Pressable
              style={[
                styles.menuOption,
                alertStyles["marked"].option,
                { justifyContent: "center" },
              ]}
              onPress={() => setConfirmMarked(false)}
            >
              <Text style={styles.buttonText}>Cancelar</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
      <Modal
        visible={volumeMenu}
        transparent
        animationType="fade"
        onRequestClose={() => setVolumeMenu(false)}
      >
        <Pressable style={styles.overlay} onPress={() => setVolumeMenu(false)}>
          <Pressable
            style={[styles.alert, alertStyles[volumeAlertKind].card]}
            onPress={(event) => event.stopPropagation()}
          >
            <Text style={styles.alertTitle}>Armazenamentos</Text>
            {volumes.map((volume) => (
              <Pressable
                key={volume.uri}
                style={[styles.menuOption, alertStyles[volumeAlertKind].option]}
                onPress={() => chooseVolume(volume)}
              >
                <Ionicons
                  name={
                    volume.removable
                      ? "hardware-chip-outline"
                      : "phone-portrait-outline"
                  }
                  size={24}
                  color={colors.accent}
                />
                <Text style={[styles.buttonText, { flex: 1 }]}>
                  {volume.name}
                  {volume.readOnly ? " (somente leitura)" : ""}
                </Text>
              </Pressable>
            ))}
            <Text style={[styles.emptyText, { marginTop: 12 }]}>
              Pendrives e cartões aparecem aqui quando reconhecidos pelo
              Android. Conectou agora? Feche e abra esta lista novamente.
            </Text>
            <Pressable
              style={[styles.menuOption, alertStyles[volumeAlertKind].option]}
              onPress={() => setVolumeMenu(false)}
            >
              <Text style={styles.buttonText}>Fechar</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
      <Modal
        visible={folderMenu}
        transparent
        animationType="fade"
        onRequestClose={() => setFolderMenu(false)}
      >
        <Pressable style={styles.overlay} onPress={() => setFolderMenu(false)}>
          <Pressable
            style={[styles.alert, alertStyles["folderMenu"].card]}
            onPress={(event) => event.stopPropagation()}
          >
            <Text style={styles.alertTitle}>Opções da pasta</Text>
            <Pressable
              style={[styles.menuOption, alertStyles["folderMenu"].option]}
              onPress={() => {
                setFolderMenu(false);
                setFolderName("");
                setFolderError("");
                setCreatingFolder(true);
              }}
            >
              <Ionicons
                name="folder-open-outline"
                size={24}
                color={colors.accent}
              />
              <Text style={styles.buttonText}>Criar pasta</Text>
            </Pressable>
            <Pressable
              style={[styles.menuOption, alertStyles["folderMenu"].option]}
              onPress={() => setFolderMenu(false)}
            >
              <Text style={styles.buttonText}>Cancelar</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
      <Modal
        visible={creatingFolder}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!folderBusy) setCreatingFolder(false);
        }}
      >
        <KeyboardAvoidingView behavior="height" style={styles.overlay}>
          <View
            style={[
              styles.alert,
              alertStyles["createFolder"].card,
              { maxHeight: "95%", flexShrink: 1 },
            ]}
          >
            <ScrollView
              keyboardShouldPersistTaps="handled"
              style={{ flexGrow: 0, flexShrink: 1 }}
            >
              <Text style={styles.alertTitle}>Criar pasta</Text>
              <Text style={styles.emptyText}>Na pasta que está aberta</Text>
              <TextInput
                style={[styles.input, { marginTop: 16 }]}
                value={folderName}
                onChangeText={(value) => {
                  setFolderName(value);
                  setFolderError("");
                }}
                placeholder="Nome da pasta"
                placeholderTextColor={colors.secondaryText}
                autoFocus
                autoCorrect={false}
                maxLength={120}
                editable={!folderBusy}
                returnKeyType="done"
                onSubmitEditing={() => void createFolder()}
                accessibilityLabel="Nome da nova pasta"
              />
              {!!folderError && (
                <Text
                  style={[
                    styles.emptyText,
                    { color: isDark ? "#FCA5A5" : "#B91C1C", marginTop: 12 },
                  ]}
                >
                  {folderError}
                </Text>
              )}
              <Pressable
                style={[
                  styles.button,
                  alertStyles["createFolder"].button,
                  { marginTop: 16 },
                ]}
                onPress={createFolder}
                disabled={folderBusy}
              >
                <Text style={styles.buttonText}>
                  {folderBusy ? "Criando..." : "Criar pasta"}
                </Text>
              </Pressable>
              <Pressable
                style={[
                  styles.menuOption,
                  alertStyles["createFolder"].option,
                  { justifyContent: "center" },
                ]}
                onPress={() => {
                  Keyboard.dismiss();
                  setCreatingFolder(false);
                }}
                disabled={folderBusy}
              >
                <Text style={styles.buttonText}>Cancelar</Text>
              </Pressable>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
      <Modal
        visible={selected !== null}
        transparent
        animationType="fade"
        onRequestClose={closeMenu}
      >
        <KeyboardAvoidingView behavior="height" style={styles.overlay}>
          <View
            style={[
              styles.alert,
              { maxHeight: "90%", flexShrink: 1 },
              alertStyles[selectedAlertKind].card,
            ]}
          >
            <ScrollView
              key={renaming ? "rename" : "options"}
              keyboardShouldPersistTaps="handled"
              scrollEnabled={!renaming}
              showsVerticalScrollIndicator={false}
            >
              <Text style={styles.alertTitle}>
                {confirmDelete
                  ? selected?.folder
                    ? "Excluir pasta?"
                    : "Excluir arquivo?"
                  : renaming
                    ? "Renomear arquivo"
                    : selected?.folder
                      ? "Opções da pasta"
                      : "Opções do arquivo"}
              </Text>

              <Text
                style={styles.emptyText}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.65}
                ellipsizeMode="middle"
              >
                {selected?.name}
              </Text>

              {confirmDelete ? (
                <>
                  <Text style={[styles.emptyText, { marginTop: 12 }]}>
                    {selected?.folder
                      ? "A pasta e todo o seu conteúdo serão movidos para a lixeira."
                      : "O arquivo será movido para a lixeira. Você poderá restaurá-lo nos Ajustes."}
                  </Text>

                  <Pressable
                    style={[
                      styles.button,
                      alertStyles[selectedAlertKind].button,
                      {
                        backgroundColor: isDark ? "#7F1D1D" : "#FECACA",
                        marginTop: 20,
                      },
                    ]}
                    onPress={deleteSelected}
                  >
                    <Text style={styles.buttonText}>Mover para a lixeira</Text>
                  </Pressable>
                </>
              ) : renaming ? (
                <>
                  <TextInput
                    style={[styles.input, { marginTop: 18 }]}
                    value={newName}
                    onChangeText={setNewName}
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoFocus
                    selectTextOnFocus
                    returnKeyType="done"
                    onSubmitEditing={() => void renameSelected()}
                    accessibilityLabel="Novo nome do arquivo"
                  />

                  <Text
                    style={[styles.emptyText, { fontSize: 12, marginTop: 8 }]}
                  >
                    {splitFileName(selected?.name ?? "").extension
                      ? `Extensão preservada: ${splitFileName(selected?.name ?? "").extension}`
                      : "Arquivo sem extensão."}
                  </Text>

                  <Pressable
                    style={[
                      styles.button,
                      alertStyles[selectedAlertKind].button,
                      { marginTop: 16 },
                    ]}
                    onPress={renameSelected}
                  >
                    <Text style={styles.buttonText}>Salvar nome</Text>
                  </Pressable>
                </>
              ) : (
                <>
                  {!(
                    selected &&
                    !selected.folder &&
                    selected.name.toLowerCase().endsWith(".zip")
                  ) && (
                    <Pressable
                      style={[
                        styles.menuOption,
                        alertStyles[selectedAlertKind].option,
                        { marginTop: 12 },
                      ]}
                      onPress={() => {
                        const item = selected;
                        closeMenu();
                        if (item) void openItem(item);
                      }}
                    >
                      <Ionicons
                        name="open-outline"
                        size={22}
                        color={colors.accent}
                      />

                      <Text style={styles.buttonText}>
                        {selected?.name.toLowerCase().endsWith(".apk")
                          ? "Instalar APK"
                          : "Abrir"}
                      </Text>
                    </Pressable>
                  )}

                  {selected &&
                    !selected.folder &&
                    selected.name.toLowerCase().endsWith(".zip") && (
                      <>
                        <Pressable
                          style={[
                            styles.menuOption,
                            alertStyles[selectedAlertKind].option,
                          ]}
                          onPress={() => void extractZip(selected, null, false)}
                        >
                          <Ionicons
                            name="download-outline"
                            size={22}
                            color={colors.accent}
                          />
                          <Text style={styles.buttonText}>Extrair aqui</Text>
                        </Pressable>
                        <Pressable
                          style={[
                            styles.menuOption,
                            alertStyles[selectedAlertKind].option,
                          ]}
                          onPress={() => void extractZip(selected, null, true)}
                        >
                          <Ionicons
                            name="folder-outline"
                            size={22}
                            color={colors.accent}
                          />
                          <Text style={styles.buttonText}>
                            Extrair para uma nova pasta
                          </Text>
                        </Pressable>
                        <Pressable
                          style={[
                            styles.menuOption,
                            alertStyles[selectedAlertKind].option,
                          ]}
                          onPress={() => void browseZip(selected, [])}
                        >
                          <Ionicons
                            name="folder-open-outline"
                            size={22}
                            color={colors.accent}
                          />
                          <Text style={styles.buttonText}>
                            Extrair para outra pasta
                          </Text>
                        </Pressable>
                      </>
                    )}
                  {!selected?.folder && (
                    <>
                      <Pressable
                        style={[
                          styles.menuOption,
                          alertStyles[selectedAlertKind].option,
                        ]}
                        onPress={() => transferSelected(false)}
                      >
                        <Ionicons
                          name="copy-outline"
                          size={22}
                          color={colors.accent}
                        />

                        <Text style={styles.buttonText}>
                          Copiar para outra pasta
                        </Text>
                      </Pressable>

                      <Pressable
                        style={[
                          styles.menuOption,
                          alertStyles[selectedAlertKind].option,
                        ]}
                        onPress={() => transferSelected(true)}
                      >
                        <Ionicons
                          name="folder-open-outline"
                          size={22}
                          color={colors.accent}
                        />

                        <Text style={styles.buttonText}>
                          Mover para outra pasta
                        </Text>
                      </Pressable>

                      <Pressable
                        style={[
                          styles.menuOption,
                          alertStyles[selectedAlertKind].option,
                        ]}
                        onPress={() => {
                          setNewName(
                            splitFileName(selected?.name ?? "").baseName,
                          );
                          setRenaming(true);
                        }}
                      >
                        <Ionicons
                          name="pencil-outline"
                          size={22}
                          color={colors.accent}
                        />

                        <Text style={styles.buttonText}>Renomear</Text>
                      </Pressable>

                      <Pressable
                        style={[
                          styles.menuOption,
                          alertStyles[selectedAlertKind].option,
                        ]}
                        onPress={shareSelected}
                      >
                        <Ionicons
                          name="share-social-outline"
                          size={22}
                          color={colors.accent}
                        />

                        <Text style={styles.buttonText}>Compartilhar</Text>
                      </Pressable>
                    </>
                  )}
                  <Pressable
                    style={[
                      styles.menuOption,
                      alertStyles[selectedAlertKind].option,
                    ]}
                    onPress={() => setConfirmDelete(true)}
                  >
                    <Ionicons
                      name="trash-outline"
                      size={22}
                      color={isDark ? "#FCA5A5" : "#B91C1C"}
                    />

                    <Text style={styles.deleteText}>Excluir</Text>
                  </Pressable>
                </>
              )}

              <Pressable
                style={[
                  styles.menuOption,
                  alertStyles[selectedAlertKind].option,
                  { justifyContent: "center" },
                ]}
                onPress={closeMenu}
              >
                <Text style={styles.buttonText}>Cancelar</Text>
              </Pressable>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal
        visible={transferTarget !== null}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!transferBusy) {
            Keyboard.dismiss();
            if (transferCreating) setTransferCreating(false);
            else setTransferTarget(null);
          }
        }}
      >
        <KeyboardAvoidingView behavior="height" style={styles.overlay}>
          <View
            style={[
              styles.alert,
              alertStyles[transferAlertKind].card,
              { maxHeight: "95%", flexShrink: 1 },
            ]}
          >
            {transferCreating && (
              <ScrollView
                keyboardShouldPersistTaps="handled"
                style={{ flexGrow: 0, flexShrink: 1 }}
                contentContainerStyle={{ paddingBottom: 4 }}
              >
                <Text style={styles.alertTitle}>Criar nova pasta</Text>
                <Text style={styles.emptyText} numberOfLines={2}>
                  {transferPath.map((folder) => folder.name).join(" / ")}
                </Text>
                <TextInput
                  style={[styles.input, { marginTop: 12 }]}
                  value={transferName}
                  onChangeText={(value) => {
                    setTransferName(value);
                    setTransferError("");
                  }}
                  placeholder="Nome da pasta"
                  placeholderTextColor={colors.secondaryText}
                  editable={!transferBusy}
                  autoCorrect={false}
                  autoFocus
                  returnKeyType="done"
                  onSubmitEditing={() => void createTransferFolder()}
                  maxLength={120}
                />
                {!!transferError && (
                  <Text
                    style={[
                      styles.emptyText,
                      { color: isDark ? "#FCA5A5" : "#B91C1C", marginTop: 8 },
                    ]}
                  >
                    {transferError}
                  </Text>
                )}
                <Pressable
                  style={[
                    styles.button,
                    alertStyles[transferAlertKind].button,
                    { marginTop: 12 },
                  ]}
                  disabled={transferBusy}
                  onPress={() => void createTransferFolder()}
                >
                  <Text style={styles.buttonText}>
                    {transferBusy ? "Criando..." : "Criar pasta"}
                  </Text>
                </Pressable>
                <Pressable
                  style={[
                    styles.menuOption,
                    alertStyles[transferAlertKind].option,
                    { justifyContent: "center" },
                  ]}
                  disabled={transferBusy}
                  onPress={() => {
                    Keyboard.dismiss();
                    setTransferCreating(false);
                    setTransferError("");
                  }}
                >
                  <Text style={styles.buttonText}>Cancelar nova pasta</Text>
                </Pressable>
              </ScrollView>
            )}
            {!transferCreating && (
              <>
                <Text style={styles.alertTitle}>
                  {transferTarget?.move ? "Mover arquivo" : "Copiar arquivo"}
                </Text>
                <Text style={styles.emptyText} numberOfLines={2}>
                  {transferTarget?.item.name}
                </Text>
                <Text
                  style={[styles.emptyText, { marginTop: 10 }]}
                  numberOfLines={3}
                >
                  {transferPath.length
                    ? transferPath.map((folder) => folder.name).join(" / ")
                    : "Escolher armazenamento"}
                </Text>
                {!transferCreating && transferPath.length > 0 && (
                  <Pressable
                    style={[
                      styles.menuOption,
                      alertStyles[transferAlertKind].option,
                    ]}
                    disabled={transferBusy}
                    onPress={() =>
                      void browseTransfer(transferPath.slice(0, -1))
                    }
                  >
                    <Ionicons
                      name="arrow-back"
                      size={22}
                      color={colors.accent}
                    />
                    <Text style={styles.buttonText}>Voltar</Text>
                  </Pressable>
                )}
                {!transferCreating &&
                  (transferBusy ? (
                    <ActivityIndicator
                      color={colors.accent}
                      style={{ margin: 18 }}
                    />
                  ) : (
                    <ScrollView
                      style={{ flexGrow: 0, flexShrink: 1 }}
                      keyboardShouldPersistTaps="handled"
                    >
                      {transferFolders.map((folder) => (
                        <Pressable
                          key={folder.uri}
                          style={[
                            styles.menuOption,
                            alertStyles[transferAlertKind].option,
                          ]}
                          onPress={() =>
                            void browseTransfer([...transferPath, folder])
                          }
                        >
                          <Ionicons
                            name="folder-outline"
                            size={22}
                            color={colors.accent}
                          />
                          <Text style={[styles.buttonText, { flex: 1 }]}>
                            {folder.name}
                          </Text>
                        </Pressable>
                      ))}
                      {!transferFolders.length && (
                        <Text style={styles.emptyText}>
                          Nenhuma pasta disponível.
                        </Text>
                      )}
                    </ScrollView>
                  ))}
                {!!transferError && (
                  <Text
                    style={[
                      styles.emptyText,
                      { color: isDark ? "#FCA5A5" : "#B91C1C", marginTop: 8 },
                    ]}
                  >
                    {transferError}
                  </Text>
                )}
                {transferPath.length > 0 && (
                  <>
                    <Pressable
                      style={[
                        styles.menuOption,
                        alertStyles[transferAlertKind].option,
                      ]}
                      disabled={transferBusy}
                      onPress={() => {
                        setTransferName("");
                        setTransferError("");
                        setTransferCreating(true);
                      }}
                    >
                      <Ionicons
                        name="add-circle-outline"
                        size={22}
                        color={colors.accent}
                      />
                      <Text style={styles.buttonText}>Criar nova pasta</Text>
                    </Pressable>
                    <Pressable
                      style={[
                        styles.button,
                        alertStyles[transferAlertKind].button,
                        transferBusy && { opacity: 0.5 },
                      ]}
                      disabled={transferBusy}
                      onPress={() => void confirmTransfer()}
                    >
                      <Text style={styles.buttonText}>
                        {transferTarget?.move ? "Mover aqui" : "Copiar aqui"}
                      </Text>
                    </Pressable>
                  </>
                )}
                <Pressable
                  style={[
                    styles.menuOption,
                    alertStyles[transferAlertKind].option,
                    { justifyContent: "center" },
                  ]}
                  disabled={transferBusy}
                  onPress={() => setTransferTarget(null)}
                >
                  <Text style={styles.buttonText}>Cancelar</Text>
                </Pressable>
              </>
            )}
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal
        visible={zipTarget !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setZipTarget(null)}
      >
        <View style={styles.overlay}>
          <View
            style={[
              styles.alert,
              alertStyles["zipDestination"].card,
              { maxHeight: "85%" },
            ]}
          >
            <Text style={styles.alertTitle}>Escolher pasta de destino</Text>
            {zipPath.length > 0 && (
              <Pressable
                style={[
                  styles.menuOption,
                  alertStyles["zipDestination"].option,
                ]}
                onPress={() =>
                  zipTarget && void browseZip(zipTarget, zipPath.slice(0, -1))
                }
              >
                <Ionicons name="arrow-back" size={22} color={colors.accent} />
                <Text style={styles.buttonText}>Voltar</Text>
              </Pressable>
            )}
            <ScrollView style={{ flexGrow: 0 }}>
              {zipFolders.map((folder) => (
                <Pressable
                  key={folder.uri}
                  style={[
                    styles.menuOption,
                    alertStyles["zipDestination"].option,
                  ]}
                  onPress={() =>
                    zipTarget &&
                    void browseZip(zipTarget, [...zipPath, folder.uri])
                  }
                >
                  <Ionicons
                    name="folder-outline"
                    size={22}
                    color={colors.accent}
                  />
                  <Text style={[styles.buttonText, { flex: 1 }]}>
                    {folder.name}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
            {zipPath.length > 0 && (
              <Pressable
                style={[styles.button, alertStyles["zipDestination"].button]}
                onPress={() =>
                  zipTarget &&
                  void extractZip(zipTarget, zipPath[zipPath.length - 1], false)
                }
              >
                <Text style={styles.buttonText}>Extrair nesta pasta</Text>
              </Pressable>
            )}
            <Pressable
              style={[
                styles.menuOption,
                alertStyles["zipDestination"].option,
                { justifyContent: "center" },
              ]}
              onPress={() => setZipTarget(null)}
            >
              <Text style={styles.buttonText}>Cancelar</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
      <Modal
        visible={photoUri !== null}
        animationType="none"
        onRequestClose={() => setPhotoUri(null)}
      >
        <View style={{ flex: 1, backgroundColor: "#07111F", paddingTop: 45 }}>
          <Pressable
            onPress={() => setPhotoUri(null)}
            style={{ alignSelf: "flex-end", padding: 18, marginRight: 8 }}
            accessibilityRole="button"
            accessibilityLabel="Fechar foto"
          >
            <Ionicons name="close-circle" size={36} color="#FFFFFF" />
          </Pressable>
          {photoUri && (
            <Image
              source={{ uri: photoUri }}
              style={{ flex: 1, width: "100%", marginBottom: 24 }}
              resizeMode="contain"
              resizeMethod="resize"
              onError={(event) => {
                setPhotoUri(null);
                showMessage(
                  "photoError",
                  "Não foi possível carregar a imagem.\n\n" +
                    event.nativeEvent.error,
                );
              }}
            />
          )}
        </View>
      </Modal>

      <Modal
        visible={message !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setMessage(null)}
      >
        <Pressable style={styles.overlay} onPress={() => setMessage(null)}>
          <Pressable
            style={[styles.alert, alertStyles[messageKind].card]}
            onPress={(event) => event.stopPropagation()}
          >
            <Text style={styles.alertTitle}>Arquivos</Text>

            <Text style={styles.emptyText}>{message}</Text>

            <Pressable
              style={[
                styles.button,
                alertStyles[messageKind].button,
                { marginTop: 20 },
              ]}
              onPress={() => setMessage(null)}
            >
              <Text style={styles.buttonText}>OK</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}
const createStyles = (
  colors: ReturnType<typeof useArchiveTheme>["colors"],
  isDark: boolean,
) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: "transparent",
      paddingBottom: 70,
    },
    header: {
      paddingTop: 210,
      paddingHorizontal: 20,
      paddingBottom: 18,
      alignItems: "center",
    },
    title: {
      color: colors.text,
      fontFamily: "Poppins_600SemiBold",
      fontSize: 25,
    },
    subtitle: {
      color: colors.secondaryText,
      fontFamily: "Poppins_400Regular",
      fontSize: 14,
      marginTop: 5,
    },
    equalButton: {
      flex: 1,
      minWidth: 110,
      minHeight: 48,
      paddingHorizontal: 8,
      paddingVertical: 8,
      gap: 5,
    },
    storageButton: {
      flex: 1,
      minWidth: 0,
      height: 48,
      paddingHorizontal: 8,
      borderRadius: 12,
      backgroundColor: colors.card,
      borderWidth: isDark ? 0 : 1.5,
      borderColor: isDark ? "transparent" : "#6595B8",
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
    },
    compactButton: {
      width: 44,
      height: 48,
      borderRadius: 12,
      backgroundColor: colors.card,
      borderWidth: isDark ? 0 : 1.5,
      borderColor: isDark ? "transparent" : "#6595B8",
      alignItems: "center",
      justifyContent: "center",
    },
    toolbar: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 20,
      gap: 12,
      height: 52,
    },
    screenButton: {
      backgroundColor: colors.card,
      borderWidth: isDark ? 0 : 1.5,
      borderColor: isDark ? "transparent" : "#6595B8",
      borderRadius: 12,
      paddingHorizontal: 18,
      paddingVertical: 13,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 10,
    },
    screenButtonText: {
      color: colors.text,
      fontFamily: "Poppins_500Medium",
      fontSize: 14,
    },
    screenEmptyText: {
      color: colors.secondaryText,
      fontFamily: "Poppins_400Regular",
      fontSize: 14,
      lineHeight: 23,
      textAlign: "center",
    },
    button: {
      backgroundColor: colors.iconBox,
      borderRadius: 12,
      paddingHorizontal: 18,
      paddingVertical: 13,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 10,
    },
    buttonText: {
      color: colors.modalText,
      fontFamily: "Poppins_500Medium",
      fontSize: 14,
    },
    back: {
      padding: 12,
      borderRadius: 12,
      backgroundColor: colors.card,
      borderWidth: isDark ? 0 : 1.5,
      borderColor: isDark ? "transparent" : "#6595B8",
    },
    pathArea: {
      paddingHorizontal: 20,
      marginTop: 14,
      height: 21,
      justifyContent: "center",
    },
    path: {
      color: colors.secondaryText,
      fontFamily: "Poppins_400Regular",
      fontSize: 12,
      marginBottom: 0,
    },
    input: {
      backgroundColor: colors.iconBox,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      paddingHorizontal: 14,
      paddingVertical: 12,
      color: colors.modalText,
      fontFamily: "Poppins_400Regular",
      fontSize: 14,
    },
    scroll: { flex: 1 },
    list: {
      paddingHorizontal: 20,
      paddingTop: 38,
      paddingBottom: 10,
      gap: 10,
    },
    row: {
      width: "100%",
      height: 65,
      flexDirection: "row",
      backgroundColor: colors.card,
      borderWidth: isDark ? 1 : 1.5,
      borderColor: isDark ? colors.border : "#6595B8",
      borderRadius: 18,
      paddingHorizontal: 10,
      alignItems: "center",
    },
    fileIconBox: {
      width: 42,
      height: 42,
      borderRadius: 12,
      backgroundColor: colors.iconBox,
      alignItems: "center",
      justifyContent: "center",
    },
    fileName: {
      flex: 1,
      minWidth: 0,
      color: colors.text,
      fontFamily: "Poppins_400Regular",
      fontSize: 14,
      textAlign: "left",
    },
    empty: {
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 24,
      borderRadius: 18,
      alignItems: "center",
      gap: 15,
    },
    emptyText: {
      color: colors.secondaryText,
      fontFamily: "Poppins_400Regular",
      fontSize: 14,
      lineHeight: 23,
      textAlign: "center",
    },
    overlay: {
      flex: 1,
      backgroundColor: isDark ? "rgba(0,0,0,0.40)" : "rgba(15,40,65,0.25)",
      justifyContent: "center",
      alignItems: "center",
      padding: 20,
    },
    alert: {
      width: "100%",
      maxWidth: 400,
      backgroundColor: colors.modal,
      borderRadius: 18,
      borderWidth: isDark ? 1 : 1.5,
      borderColor: isDark ? colors.border : "#6595B8",
      padding: 24,
    },
    alertTitle: {
      color: colors.modalText,
      fontFamily: "Poppins_600SemiBold",
      fontSize: 20,
      marginBottom: 12,
      textAlign: "center",
    },
    itemContent: {
      flex: 1,
      minWidth: 0,
      height: "100%",
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
    },
    moreButton: {
      width: 36,
      height: 44,
      alignItems: "center",
      justifyContent: "center",
    },
    menuOption: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      paddingVertical: 15,
      paddingHorizontal: 10,
    },
    deleteText: {
      color: isDark ? "#FCA5A5" : "#B91C1C",
      fontFamily: "Poppins_500Medium",
      fontSize: 14,
    },
  });

// ESTILOS INDIVIDUAIS DOS ALERTAS — ajuste cada bloco separadamente.
type AlertKind =
  | "marked"
  | "volume"
  | "volumeExternal"
  | "folderMenu"
  | "createFolder"
  | "deleteFolder"
  | "deleteFile"
  | "rename"
  | "folder"
  | "file"
  | "zip"
  | "apk"
  | "copy"
  | "move"
  | "copyCreateFolder"
  | "moveCreateFolder"
  | "zipDestination"
  | "pickerConfirm"
  | "pickerCancel"
  | "storageDisconnected"
  | "refreshError"
  | "nativeUnavailable"
  | "permissionError"
  | "volumeUnavailable"
  | "volumeListError"
  | "volumeChooseError"
  | "loadMoreError"
  | "navigateError"
  | "installPermission"
  | "openError"
  | "folderRefreshError"
  | "deleteError"
  | "deleteRefreshError"
  | "markedError"
  | "invalidName"
  | "renameError"
  | "transferResult"
  | "extractSuccess"
  | "extractError"
  | "zipBrowseError"
  | "shareError"
  | "photoError";
type AlertVisual = {
  card: import("react-native").ViewStyle;
  option: import("react-native").ViewStyle;
  button: import("react-native").ViewStyle;
};

// ALERTAS — ARQUIVOS
const arquivosAlerts: Record<AlertKind, AlertVisual> = {
  // ARQUIVOS — Excluir itens selecionados
  marked: {
    card: {
      marginTop: 185,
      padding: 3,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 7,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // ARQUIVOS — Selecionar armazenamento
  volume: {
    card: {
      marginTop: 275,
      padding: 18,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 19,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // ARQUIVOS — Armazenamentos com pendrive conectado
volumeExternal: {
  card: {
    marginTop: 250,
    padding: 20,
    width: "100%",
    maxWidth: 400,
    borderRadius: 18,
  },
  option: {
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  button: {
    paddingVertical: 13,
    paddingHorizontal: 18,
  },
},

  // ARQUIVOS — Opções da pasta — Criar pasta
  folderMenu: {
    card: {
      marginTop: 196,
      padding: 24,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 18,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // ARQUIVOS — Criar pasta
  createFolder: {
    card: {
      marginTop: 0,
      padding: 24,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 15,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // ARQUIVOS — Excluir pasta
  deleteFolder: {
    card: {
      marginTop: 260,
      padding: 25,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 11,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // ARQUIVOS — Excluir arquivo
  deleteFile: {
    card: {
      marginTop: 268,
      padding: 20,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 15,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // ARQUIVOS — Renomear
  rename: {
    card: {
      marginTop: 220,
      padding: 15,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
      transform: [{ translateY: 15 }],
    },
    option: {
      paddingVertical: 15,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // ARQUIVOS — Opções de uma pasta
  folder: {
    card: {
      marginTop: 195,
      padding: 8,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 8,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // ARQUIVOS — Opções de um arquivo
  file: {
    card: {
      marginTop: 346,
      padding: 9,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 7,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // ARQUIVOS — Opções de arquivo ZIP
  zip: {
    card: {
      marginTop: 342,
      padding: 5,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 4,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // ARQUIVOS — Opções de arquivo APK
  apk: {
    card: {
      marginTop: 340,
      padding: 5,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 8,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // ARQUIVOS — Copiar arquivo
  copy: {
    card: {
      marginTop: 195,
      padding: 5,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 14,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // ARQUIVOS — Mover arquivo
  move: {
    card: {
      marginTop: 195,
      padding: 5,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 14,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // ARQUIVOS — Criar pasta ao copiar
  copyCreateFolder: {
    card: {
      marginTop: 0,
      padding: 24,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 15,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // ARQUIVOS — Criar pasta ao mover
  moveCreateFolder: {
    card: {
      marginTop: 0,
      padding: 24,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 15,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // ARQUIVOS — Destino da extração ZIP
  zipDestination: {
    card: {
      marginTop: 170,
      padding: 41,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 8,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // ARQUIVOS — Confirmar seleção de arquivos — erro
  pickerConfirm: {
    card: {
      marginTop: 0,
      padding: 24,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 15,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // ARQUIVOS — Cancelar seleção — erro
  pickerCancel: {
    card: {
      marginTop: 0,
      padding: 24,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 15,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // ARQUIVOS — Armazenamento desconectado
  storageDisconnected: {
    card: {
      marginTop: 189,
      padding: 25,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 15,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // ARQUIVOS — Erro ao atualizar
  refreshError: {
    card: {
      marginTop: 0,
      padding: 24,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 15,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // ARQUIVOS — Módulo nativo indisponível
  nativeUnavailable: {
    card: {
      marginTop: 0,
      padding: 24,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 15,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // ARQUIVOS — Erro de permissão
  permissionError: {
    card: {
      marginTop: 0,
      padding: 24,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 15,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // ARQUIVOS — Volume indisponível
  volumeUnavailable: {
    card: {
      marginTop: 0,
      padding: 24,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 15,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // ARQUIVOS — Erro ao listar volumes
  volumeListError: {
    card: {
      marginTop: 0,
      padding: 24,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 15,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // ARQUIVOS — Erro ao escolher volume
  volumeChooseError: {
    card: {
      marginTop: 0,
      padding: 24,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 15,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // ARQUIVOS — Erro ao carregar mais arquivos
  loadMoreError: {
    card: {
      marginTop: 0,
      padding: 24,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 15,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // ARQUIVOS — Erro ao abrir pasta
  navigateError: {
    card: {
      marginTop: 0,
      padding: 24,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 15,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // ARQUIVOS — Permissão de instalação
  installPermission: {
    card: {
      marginTop: 0,
      padding: 24,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 15,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // ARQUIVOS — Erro ao abrir arquivo
  openError: {
    card: {
      marginTop: 0,
      padding: 24,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 15,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // ARQUIVOS — Erro ao atualizar pasta
  folderRefreshError: {
    card: {
      marginTop: 0,
      padding: 24,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 15,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // ARQUIVOS — Erro ao excluir
  deleteError: {
    card: {
      marginTop: 0,
      padding: 24,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 15,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // ARQUIVOS — Erro ao atualizar após exclusão
  deleteRefreshError: {
    card: {
      marginTop: 0,
      padding: 24,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 15,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // ARQUIVOS — Erro ao excluir itens selecionados
  markedError: {
    card: {
      marginTop: 0,
      padding: 24,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 15,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // ARQUIVOS — Nome inválido
  invalidName: {
    card: {
      marginTop: 0,
      padding: 24,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 15,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // ARQUIVOS — Erro ao renomear
  renameError: {
    card: {
      marginTop: 0,
      padding: 24,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 15,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // ARQUIVOS — Resultado da transferência
  transferResult: {
    card: {
      marginTop: 0,
      padding: 24,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 15,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // ARQUIVOS — Arquivos extraídos com sucesso
  extractSuccess: {
    card: {
      marginTop: 182,
      padding: 40,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 8,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // ARQUIVOS — Erro ao extrair arquivos
  extractError: {
    card: {
      marginTop: 250,
      padding: 26,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 18,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // ARQUIVOS — Erro ao navegar no ZIP
  zipBrowseError: {
    card: {
      marginTop: 0,
      padding: 24,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 15,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // ARQUIVOS — Erro ao compartilhar
  shareError: {
    card: {
      marginTop: 0,
      padding: 24,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 15,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // ARQUIVOS — Erro ao abrir foto
  photoError: {
    card: {
      marginTop: 0,
      padding: 24,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 15,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },
};

// ALERTAS — DOWNLOADS
const downloadsAlerts: Record<AlertKind, AlertVisual> = {
  // DOWNLOADS — Excluir itens selecionados
  marked: {
    card: {
      marginTop: 185,
      padding: 3,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 7,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // DOWNLOADS — Selecionar armazenamento
  volume: {
    card: {
      marginTop: 0,
      padding: 24,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 15,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  volumeExternal: {
  card: {
    marginTop: 190,
    padding: 19,
    width: "100%",
    maxWidth: 400,
    borderRadius: 18,
  },
  option: {
    paddingVertical: 15,
    paddingHorizontal: 10,
  },
  button: {
    paddingVertical: 13,
    paddingHorizontal: 18,
  },
},

  // DOWNLOADS — Opções da pasta — Criar pasta
  folderMenu: {
    card: {
      marginTop: 196,
      padding: 24,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 18,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // DOWNLOADS — Criar pasta
  createFolder: {
    card: {
      marginTop: 0,
      padding: 24,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 15,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // DOWNLOADS — Excluir pasta
  deleteFolder: {
    card: {
      marginTop: 260,
      padding: 28,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 11,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // DOWNLOADS — Excluir arquivo
  deleteFile: {
    card: {
      marginTop: 268,
      padding: 20,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 15,
      paddingHorizontal: 14,
    },
    button: {
      paddingVertical: 10,
      paddingHorizontal: 18,
    },
  },

  // DOWNLOADS — Renomear
  rename: {
    card: {
      marginTop: 220,
      padding: 15,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
      transform: [{ translateY: 15 }],
    },
    option: {
      paddingVertical: 15,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // DOWNLOADS — Opções de uma pasta
  folder: {
    card: {
      marginTop: 197,
      padding: 0,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 10,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // DOWNLOADS — Opções de um arquivo
  file: {
    card: {
      marginTop: 346,
      padding: 9,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 7,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // DOWNLOADS — Opções de arquivo ZIP
  zip: {
    card: {
      marginTop: 323,
      padding: 7,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 5,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // DOWNLOADS — Opções de arquivo APK
  apk: {
    card: {
      marginTop: 338,
      padding: 7,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 7.5,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // DOWNLOADS — Copiar arquivo
  copy: {
    card: {
      marginTop: 195,
      padding: 5,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 14,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // DOWNLOADS — Mover arquivo
  move: {
    card: {
      marginTop: 195,
      padding: 5,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 14,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // DOWNLOADS — Criar pasta ao copiar
  copyCreateFolder: {
    card: {
      marginTop: 0,
      padding: 24,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 15,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // DOWNLOADS — Criar pasta ao mover
  moveCreateFolder: {
    card: {
      marginTop: 0,
      padding: 24,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 15,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // DOWNLOADS — Destino da extração ZIP
  zipDestination: {
    card: {
      marginTop: 195,
      padding: 31,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 15,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // DOWNLOADS — Confirmar seleção de arquivos — erro
  pickerConfirm: {
    card: {
      marginTop: 0,
      padding: 24,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 15,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // DOWNLOADS — Cancelar seleção — erro
  pickerCancel: {
    card: {
      marginTop: 0,
      padding: 24,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 15,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // DOWNLOADS — Armazenamento desconectado
  storageDisconnected: {
    card: {
      marginTop: 0,
      padding: 24,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 15,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // DOWNLOADS — Erro ao atualizar
  refreshError: {
    card: {
      marginTop: 0,
      padding: 24,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 15,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // DOWNLOADS — Módulo nativo indisponível
  nativeUnavailable: {
    card: {
      marginTop: 0,
      padding: 24,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 15,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // DOWNLOADS — Erro de permissão
  permissionError: {
    card: {
      marginTop: 0,
      padding: 24,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 15,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // DOWNLOADS — Volume indisponível
  volumeUnavailable: {
    card: {
      marginTop: 0,
      padding: 24,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 15,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // DOWNLOADS — Erro ao listar volumes
  volumeListError: {
    card: {
      marginTop: 0,
      padding: 24,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 15,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // DOWNLOADS — Erro ao escolher volume
  volumeChooseError: {
    card: {
      marginTop: 0,
      padding: 24,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 15,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // DOWNLOADS — Erro ao carregar mais arquivos
  loadMoreError: {
    card: {
      marginTop: 0,
      padding: 24,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 15,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // DOWNLOADS — Erro ao abrir pasta
  navigateError: {
    card: {
      marginTop: 0,
      padding: 24,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 15,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // DOWNLOADS — Permissão de instalação
  installPermission: {
    card: {
      marginTop: 0,
      padding: 24,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 15,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // DOWNLOADS — Erro ao abrir arquivo
  openError: {
    card: {
      marginTop: 0,
      padding: 24,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 15,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // DOWNLOADS — Erro ao atualizar pasta
  folderRefreshError: {
    card: {
      marginTop: 0,
      padding: 24,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 15,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // DOWNLOADS — Erro ao excluir
  deleteError: {
    card: {
      marginTop: 0,
      padding: 24,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 15,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // DOWNLOADS — Erro ao atualizar após exclusão
  deleteRefreshError: {
    card: {
      marginTop: 0,
      padding: 24,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 15,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // DOWNLOADS — Erro ao excluir itens selecionados
  markedError: {
    card: {
      marginTop: 0,
      padding: 24,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 15,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // DOWNLOADS — Nome inválido
  invalidName: {
    card: {
      marginTop: 0,
      padding: 24,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 15,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // DOWNLOADS — Erro ao renomear
  renameError: {
    card: {
      marginTop: 0,
      padding: 24,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 15,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // DOWNLOADS — Resultado da transferência
  transferResult: {
    card: {
      marginTop: 0,
      padding: 24,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 15,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // DOWNLOADS — Arquivos extraídos com sucesso
  extractSuccess: {
    card: {
      marginTop: 195,
      padding: 40,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 15,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // DOWNLOADS — Erro ao extrair arquivos
  extractError: {
    card: {
      marginTop: 270,
      padding: 17,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 15,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // DOWNLOADS — Erro ao navegar no ZIP
  zipBrowseError: {
    card: {
      marginTop: 0,
      padding: 24,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 15,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // DOWNLOADS — Erro ao compartilhar
  shareError: {
    card: {
      marginTop: 0,
      padding: 24,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 15,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },

  // DOWNLOADS — Erro ao abrir foto
  photoError: {
    card: {
      marginTop: 0,
      padding: 24,
      width: "100%",
      maxWidth: 400,
      borderRadius: 18,
    },
    option: {
      paddingVertical: 15,
      paddingHorizontal: 10,
    },
    button: {
      paddingVertical: 13,
      paddingHorizontal: 18,
    },
  },
};
