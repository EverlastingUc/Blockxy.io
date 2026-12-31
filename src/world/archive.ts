import { SeededTerrain, type SeedSave } from "./generation";
import { validateRuntime, type RuntimeSave } from "./runtime";
export interface Archive extends SeedSave {
  runtime?: RuntimeSave;
  stamp?: number;
}
export function decode(a: Archive) {
  const terrain = SeededTerrain.parse(a);
  if (a.runtime) validateRuntime(a.runtime);
  return terrain;
}
let db: Promise<IDBDatabase> | undefined;
function open() {
  return (db ??= new Promise((resolve, reject) => {
    const request = indexedDB.open("blockxy-archive", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("worlds");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }));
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
