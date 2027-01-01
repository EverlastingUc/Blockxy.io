import type {CaptureKind, ProfileCapture} from "./profile-model";

export const MAX_CAPTURE_BYTES = 32 * 1024 * 1024;
export const MAX_GALLERY_BYTES = 64 * 1024 * 1024;
export const MAX_GALLERY_COUNT = 40;

export interface CaptureLibrary {
  list(): Promise<ProfileCapture[]>;
  save(kind: CaptureKind, blob: Blob, purpose?: "gallery"|"status"): Promise<ProfileCapture>;
  publish(id: string, published: boolean): Promise<void>;
  remove(id: string): Promise<void>;
}

export function captureQuotaError(items: readonly ProfileCapture[], incoming: Blob): string | undefined {
  if (!incoming.size || incoming.size > MAX_CAPTURE_BYTES) return "Capture is empty or exceeds the 32 MiB limit.";
  if (items.length >= MAX_GALLERY_COUNT || items.reduce((sum, item) => sum + item.blob.size, incoming.size) > MAX_GALLERY_BYTES)
    return "Camera gallery is full. Delete an old capture first.";
  return undefined;
}

export function isCameraMedia(kind: CaptureKind, blob: Blob): boolean {
  return kind === "screenshot" ? blob.type === "image/png" : /^video\/(webm|mp4)(;.*)?$/i.test(blob.type);
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("blockxy-camera", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("captures", {keyPath:"id"});
    let blocked=false;
    request.onblocked = () => {blocked=true;reject(Error("Camera storage is blocked by another tab."));};
    request.onsuccess = () => {if(blocked)request.result.close();else resolve(request.result);};
    request.onerror = () => reject(request.error ?? Error("Camera storage unavailable."));
  });
}

function captureId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), value => value.toString(16).padStart(2,"0")).join("");
}

/** Browser-local gallery. IDB transactions keep quota and published state consistent across tabs. */
export class LocalCaptureLibrary implements CaptureLibrary {
  private database?: Promise<IDBDatabase>;
  private open() {
    return this.database ??= openDatabase().then(db => {
      db.onversionchange = () => {db.close();this.database=undefined;};
      return db;
    }).catch(error => {this.database=undefined;throw error;});
  }

  async list(): Promise<ProfileCapture[]> {
    const db = await this.open();
    return new Promise((resolve,reject) => {
      const request = db.transaction("captures").objectStore("captures").getAll();
      request.onsuccess = () => resolve((request.result as ProfileCapture[]).sort((a,b)=>(b.capturedAt??0)-(a.capturedAt??0)));
      request.onerror = () => reject(request.error ?? Error("Could not read camera gallery."));
    });
  }

  async save(kind: CaptureKind, blob: Blob, purpose?: "gallery"|"status"): Promise<ProfileCapture> {
    if (!isCameraMedia(kind,blob)) throw Error("Unsupported camera media.");
    const record: ProfileCapture = {id:captureId(),kind,blob,capturedAt:Date.now(),published:false,purpose:purpose??"gallery"};
    const db = await this.open();
    return new Promise((resolve,reject) => {
      const tx=db.transaction("captures","readwrite"), store=tx.objectStore("captures");
      let problem: string | undefined;
      const request=store.getAll();
      request.onsuccess=()=>{
        problem=captureQuotaError(request.result as ProfileCapture[],blob);
        if(problem){tx.abort();return;}
        store.add(record);
      };
      tx.oncomplete=()=>resolve(record);
      tx.onabort=()=>reject(Error(problem??tx.error?.message??"Could not save camera capture."));
    });
  }

  async publish(id:string,published:boolean):Promise<void>{
    const db=await this.open();
    return new Promise((resolve,reject)=>{
      const tx=db.transaction("captures","readwrite"),store=tx.objectStore("captures");
      let missing=false;
      const request=store.get(id);
      request.onsuccess=()=>{
        const item=request.result as ProfileCapture|undefined;
        if(!item||published&&item.purpose!=="status"){missing=true;tx.abort();return;}
        store.put({...item,published,publishedAt:published?Date.now():undefined});
      };
      tx.oncomplete=()=>resolve();
      tx.onabort=()=>reject(Error(missing?"Capture no longer exists.":tx.error?.message??"Could not update status."));
    });
  }

  async remove(id:string):Promise<void>{
    const db=await this.open();
    return new Promise((resolve,reject)=>{
      const tx=db.transaction("captures","readwrite");
      tx.objectStore("captures").delete(id);
      tx.oncomplete=()=>resolve();
      tx.onabort=()=>reject(Error(tx.error?.message??"Could not delete capture."));
    });
  }
}
