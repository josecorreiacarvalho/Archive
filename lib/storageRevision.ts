export const storageState = {
  revision: 0,
};

export function invalidateStorage() {
  storageState.revision++;
}