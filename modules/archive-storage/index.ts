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
  type: "audio" | "video" | "image" | "pdf" | "txt" | "doc" | "docx" | "xls" | "xlsx" | "ppt" | "pptx";
  multiple: boolean;
};

type ArchiveStorageModule = {
  getPickerRequest(): PickerRequest | null;
  finishPicker(uris: string[]): Promise<void>;
  cancelPicker(): Promise<void>;
  getVolumes(): Promise<StorageVolume[]>;
  deleteEmptyDirectory(uri: string): Promise<void>;
  deleteDirectory(uri: string): Promise<void>;
  listDirectory(uri: string): Promise<StorageEntry[]>;
  findFilesPage(extensions: string[], offset: number, limit: number): Promise<{
    items: StorageEntry[];
    hasMore: boolean;
    nextOffset: number;
  }>;
  hasAccess(): boolean;
  createDirectory(uri: string, name: string): Promise<string>;
  extractZip(uri: string, destinationUri: string | null, newFolder: boolean): Promise<string>;
  openFile(uri: string): Promise<"opened" | "install_permission_required" | void>;
  requestAccess(): void;
  getStorageInfo(): Promise<StorageInfo>;
};

const ArchiveStorage = requireOptionalNativeModule<ArchiveStorageModule>("ArchiveStorage");

export default ArchiveStorage;
