import { SeededTerrain, type SeedSave } from "./generation";
import { validateRuntime, type RuntimeSave } from "./runtime";
export interface Archive extends SeedSave {
  runtime?: RuntimeSave;
  stamp?: number;
}
export function decode(a: Archive) {
  const terrain = SeededTerrain.parse(a);
  if (a.runtime !== undefined) validateRuntime(a.runtime);
  if (a.stamp !== undefined && (!Number.isSafeInteger(a.stamp) || a.stamp < 0)) throw new TypeError("Invalid archive timestamp");
  return terrain;
}
/** A late automatic recovery must not overwrite edits to the running session. */
export interface RecoveryState {
  terrain: SeededTerrain;
  worldRevision: number;
  runtimeRevision: number;
  stamp: number;
}
export function canRestoreCheckpoint(before: RecoveryState, current: RecoveryState, checkpoint: Archive): boolean {
  return before.terrain === current.terrain &&
    before.worldRevision === current.worldRevision &&
    before.runtimeRevision === current.runtimeRevision &&
    before.stamp === current.stamp &&
    checkpoint.seed === current.terrain.seed &&
    Number.isSafeInteger(checkpoint.stamp) && (checkpoint.stamp ?? 0) > current.stamp;
}
let db: Promise<IDBDatabase> | undefined;
function open() {
  return (db ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("blockxy-archive", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("worlds");
    request.onsuccess = () => {
      const database = request.result;
      database.onversionchange = () => { database.close(); db = undefined; };
      resolve(database);
    };
    request.onerror = () => reject(request.error);
  }).catch(error => { db = undefined; throw error; }));
}
export async function checkpoint(data: Archive) {
  const database = await open();
  return new Promise<void>((resolve, reject) => {
    const tx = database.transaction("worlds", "readwrite"),
      store = tx.objectStore("worlds");
    const prev = store.get(data.seed);
    prev.onsuccess = () => {
      if (prev.result) {
        if (prev.result.stamp > data.stamp!) return;
        store.put(prev.result, ["previous", data.seed]);
      }
      store.put(data, data.seed);
    };
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
  });
}
export async function recover(seed: string, previous = false) {
  const database = await open();
  return new Promise<Archive | undefined>((resolve, reject) => {
    const r = database
      .transaction("worlds")
      .objectStore("worlds")
      .get(previous ? ["previous", seed] : seed);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
export async function deletePrevious(seed:string):Promise<void>{
  const database=await open();
  return new Promise((resolve,reject)=>{
    const tx=database.transaction("worlds","readwrite");
    tx.objectStore("worlds").delete(["previous",seed]);
    tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error);
  });
}

/** Enumerate checkpoint keys without loading chunk/edit payloads. */
export async function checkpointKeys(): Promise<IDBValidKey[]> {
  const database = await open();
  return new Promise((resolve, reject) => {
    const request = database.transaction("worlds").objectStore("worlds").getAllKeys();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
