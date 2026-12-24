import AsyncStorage from "@react-native-async-storage/async-storage";
import { Directory, File } from "expo-file-system";

import ArchiveStorage from "../modules/archive-storage";

export type ArchiveHomeItem = {
  uri: string;
  name: string;
  folder: boolean;
};

type HomeRecords = {
  favorites: ArchiveHomeItem[];
  recents: ArchiveHomeItem[];
};

const STORAGE_KEY = "@archive:home-records";
const MAX_RECENTS = 60;
const MAX_RESULTS = 200;

let pending: Promise<unknown> = Promise.resolve();

function normalizeUri(uri: string) {
  return uri.replace(/\/+$/, "");
}

function visibleEntry(item: ArchiveHomeItem) {
  if (!item.uri.startsWith("file://") || !item.name || item.name.startsWith(".")) {
    return false;
  }

  try {
    const parts = decodeURIComponent(item.uri).split("/").filter(Boolean);
    return !parts.some((part) => part.startsWith("."));
  } catch {
    return false;
  }
}

export function archiveItemExists(item: ArchiveHomeItem) {
  if (!visibleEntry(item)) return false;

  try {
    return item.folder
      ? new Directory(item.uri).exists
      : new File(item.uri).exists;
  } catch {
    return false;
  }
}

function validEntries(value: unknown): ArchiveHomeItem[] {
  if (!Array.isArray(value)) return [];

  return value.filter((entry): entry is ArchiveHomeItem =>
    !!entry &&
    typeof entry.uri === "string" &&
    typeof entry.name === "string" &&
    typeof entry.folder === "boolean",
  );
}

async function readRecords(): Promise<HomeRecords> {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);

  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      return {
        favorites: validEntries(parsed?.favorites),
        recents: validEntries(parsed?.recents),
      };
    } catch {
      // Um registro antigo inválido não deve impedir a abertura do Archive.
    }
  }

  return { favorites: [], recents: [] };
}

function updateRecords(
  update: (records: HomeRecords) => HomeRecords,
): Promise<HomeRecords> {
  const operation = pending.then(async () => {
    const next = update(await readRecords());
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    return next;
  });

  pending = operation.catch(() => {});
  return operation;
}

export async function loadArchiveHomeRecords(): Promise<HomeRecords> {
  await pending;
  const records = await readRecords();

  // Apenas filtra na exibição: um pendrive pode estar desconectado.
  return {
    favorites: records.favorites.filter(archiveItemExists),
    recents: records.recents.filter(archiveItemExists),
  };
}

export async function recordArchiveRecent(item: ArchiveHomeItem) {
  if (!archiveItemExists(item)) return;

  await updateRecords((records) => ({
    ...records,
    recents: [
      item,
      ...records.recents.filter((entry) => entry.uri !== item.uri),
    ].slice(0, MAX_RECENTS),
  }));
}

export async function toggleArchiveFavorite(item: ArchiveHomeItem) {
  if (!archiveItemExists(item)) return;

  await updateRecords((records) => ({
    ...records,
    favorites: records.favorites.some((entry) => entry.uri === item.uri)
      ? records.favorites.filter((entry) => entry.uri !== item.uri)
      : [item, ...records.favorites],
  }));
}

export async function clearArchiveRecents() {
  await updateRecords((records) => ({
    ...records,
    recents: [],
  }));
}

export async function clearArchiveFavorites() {
  await updateRecords((records) => ({
    ...records,
    favorites: [],
  }));
}

function normalizeName(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("pt-BR");
}

export async function searchArchiveFiles(
  query: string,
  cancelled: () => boolean,
): Promise<{ items: ArchiveHomeItem[]; limited: boolean }> {
  const native = ArchiveStorage;
  if (!native || !native.hasAccess()) {
    throw new Error("Autorize o acesso ao armazenamento.");
  }

  const term = normalizeName(query.trim());
  if (!term || cancelled()) return { items: [], limited: false };

  const info = await native.getStorageInfo();
  let roots = [info.rootUri];

  try {
    if (typeof native.getVolumes === "function") {
      const volumes = await native.getVolumes();
      roots = [...new Set([...roots, ...volumes.map((volume) => volume.uri)])];
    }
  } catch {
    // O armazenamento interno continua pesquisável.
  }

  const queue = roots.map(normalizeUri);
  const visited = new Set<string>();
  const found = new Map<string, ArchiveHomeItem>();
  let cursor = 0;

  while (cursor < queue.length && !cancelled()) {
    const uri = queue[cursor++];
    if (visited.has(uri)) continue;
    visited.add(uri);

    let entries: ArchiveHomeItem[];
    try {
      entries = await native.listDirectory(uri);
    } catch {
      // Algumas pastas são protegidas pelo Android.
      continue;
    }

    for (const item of entries) {
      if (cancelled()) return { items: [], limited: false };
      if (!visibleEntry(item)) continue;

      if (normalizeName(item.name).includes(term) && archiveItemExists(item)) {
        found.set(normalizeUri(item.uri), item);
        if (found.size >= MAX_RESULTS) {
          return { items: [...found.values()], limited: true };
        }
      }

      if (item.folder && !visited.has(normalizeUri(item.uri))) {
        queue.push(normalizeUri(item.uri));
      }
    }

    // Permite atualizar a interface durante a pesquisa de muitas pastas.
    if (cursor % 30 === 0) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }
  }

  return {
    items: [...found.values()].sort(
      (a, b) => Number(b.folder) - Number(a.folder) ||
        a.name.localeCompare(b.name, "pt-BR"),
    ),
    limited: false,
  };
}
