import { requireOptionalNativeModule } from "expo-modules-core";

export type StorageInfo = {
  rootUri: string;
  downloadsUri: string;
  totalBytes: number;
  freeBytes: number;
};

export type StorageEntry = {
  uri: string;
  name: string;
  folder: boolean;
};

export type StorageVolume = {
  uri: string;
  name: string;
  removable: boolean;
  readOnly: boolean;
};

export type PickerRequest = {
  type:
    | "audio"
    | "video"
    | "image"
    | "pdf"
    | "txt"
    | "doc"
    | "docx"
    | "xls"
    | "xlsx"
    | "ppt"
    | "pptx";
  multiple: boolean;
};

export type TrashInfo = {
  count: number;
  totalBytes: number;
};

export type TrashResult = {
  succeeded: number;
  failed: number;
};

type ArchiveStorageModule = {
  getPickerRequest(): PickerRequest | null;
  finishPicker(uris: string[]): Promise<void>;
  cancelPicker(): Promise<void>;

  getVolumes(): Promise<StorageVolume[]>;

  deleteEmptyDirectory(uri: string): Promise<void>;
  deleteDirectory(uri: string): Promise<void>;

  moveToTrash(uri: string): Promise<void>;
  getTrashInfo(): Promise<TrashInfo>;
  restoreTrash(): Promise<TrashResult>;
  emptyTrash(): Promise<TrashResult>;

  listDirectory(uri: string): Promise<StorageEntry[]>;

  findFilesPage(
    extensions: string[],
    offset: number,
    limit: number
  ): Promise<{
    items: StorageEntry[];
    hasMore: boolean;
    nextOffset: number;
  }>;

  hasAccess(): boolean;

  createDirectory(
    uri: string,
    name: string
  ): Promise<string>;

  transferFile(
    uri: string,
    destinationUri: string,
    move: boolean
  ): Promise<{
    moved: boolean;
  }>;

  extractZip(
    uri: string,
    destinationUri: string | null,
    newFolder: boolean
  ): Promise<string>;

  openFile(
    uri: string
  ): Promise<"opened" | "install_permission_required" | void>;

  requestAccess(): void;

  getStorageInfo(): Promise<StorageInfo>;
};

const ArchiveStorage =
  requireOptionalNativeModule<ArchiveStorageModule>(
    "ArchiveStorage"
  );

export default ArchiveStorage;