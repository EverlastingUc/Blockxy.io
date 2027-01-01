import {MAX_CAPTURE_BYTES, type CaptureLibrary} from "../profile-captures";

export const RECORDING_LIMIT_MS = 30_000;
export const CAPTURE_FPS = 24;
export function captureDimensions(width:number,height:number):{width:number;height:number} {
  const scale=Math.min(1,1280/Math.max(1,width),720/Math.max(1,height));
  return {width:Math.max(2,Math.floor(width*scale/2)*2),height:Math.max(2,Math.floor(height*scale/2)*2)};
}
const formats=["video/webm;codecs=vp8","video/webm","video/mp4"];
function recordingFormat():string|undefined {
  if(typeof MediaRecorder==="undefined"||typeof MediaRecorder.isTypeSupported!=="function")return undefined;
  return formats.find(format=>MediaRecorder.isTypeSupported(format));
}

type Recording={canvas:HTMLCanvasElement;context:CanvasRenderingContext2D;recorder:MediaRecorder;stream:MediaStream;chunks:Blob[];bytes:number;started:number;lastFrame:number;timer:ReturnType<typeof setTimeout>;discard:boolean;finishing:boolean};

/** Reads only the game's rendered canvas, on the same frame as the WebGL draw. */
export class GameCamera {
  private screenshotPending=false;
  private screenshotPurpose:"gallery"|"status"="gallery";
  private screenshotSaving=false;
  private recordPending=false;
  private recording?:Recording;
  constructor(private library:CaptureLibrary,private notify:(message:string)=>void,private changed:()=>void=()=>{}){}
  get recordingActive(){return this.recordPending||!!this.recording;}
  get busy(){return this.recordingActive||this.screenshotPending||this.screenshotSaving;}
  get videoSupported(){return typeof HTMLCanvasElement!=="undefined"&&typeof HTMLCanvasElement.prototype.captureStream==="function"&&!!recordingFormat();}
  screenshot(purpose:"gallery"|"status"="gallery"){
    if(this.screenshotPending||this.screenshotSaving){this.notify("Screenshot is already being saved.");return;}
    this.screenshotPurpose=purpose;this.screenshotPending=true;this.changed();
  }
  start(){
    if(this.recordingActive)return;
    if(!this.videoSupported){this.notify("Video recording is unavailable in this browser.");return;}
    this.recordPending=true;this.changed();
  }
  stop(){
    this.recordPending=false;
    const session=this.recording;
    if(session&&session.recorder.state!=="inactive"){
      try{session.recorder.stop();}catch{this.finish(session,true);}
    }
    this.changed();
  }
  cancelPending(){
    this.recordPending=false;this.screenshotPending=false;this.stop();
  }
  private canvas(source:HTMLCanvasElement){
    const canvas=document.createElement("canvas");
    const size=captureDimensions(source.width,source.height);canvas.width=size.width;canvas.height=size.height;
    const context=canvas.getContext("2d",{alpha:false});
    if(!context)throw Error("Camera canvas unavailable.");
    return {canvas,context};
  }
  private async saveScreenshot(source:HTMLCanvasElement){
    this.screenshotSaving=true;this.changed();
    try{
      const {canvas,context}=this.canvas(source);
      context.drawImage(source,0,0,canvas.width,canvas.height);
      const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(value=>value?resolve(value):reject(Error("Could not encode screenshot.")),"image/png"));
      await this.library.save("screenshot",blob,this.screenshotPurpose);this.notify(this.screenshotPurpose==="status"?"Status photo captured. Publish it from your profile.":"Screenshot saved to camera gallery.");
    }catch(error){this.notify(error instanceof Error?error.message:"Could not save screenshot.");}
    finally{this.screenshotSaving=false;this.changed();}
  }
  private begin(source:HTMLCanvasElement,now:number){
    this.recordPending=false;
    let stream:MediaStream|undefined;
    try{
      const {canvas,context}=this.canvas(source),mimeType=recordingFormat();
      if(!mimeType)throw Error("Video recording is unavailable.");
      context.drawImage(source,0,0,canvas.width,canvas.height);
      stream=canvas.captureStream(CAPTURE_FPS);
      const recorder=new MediaRecorder(stream,{mimeType,videoBitsPerSecond:2_000_000});
      const session:Recording={canvas,context,recorder,stream,chunks:[],bytes:0,started:now,lastFrame:now,
        timer:setTimeout(()=>this.stop(),RECORDING_LIMIT_MS),discard:false,finishing:false};
      this.recording=session;
      recorder.ondataavailable=event=>{
        if(this.recording!==session||session.discard||!event.data.size)return;
        session.bytes+=event.data.size;
        if(session.bytes>MAX_CAPTURE_BYTES){session.discard=true;this.stop();return;}
        session.chunks.push(event.data);
      };
      recorder.onerror=()=>{session.discard=true;this.finish(session,true);};
      recorder.onstop=()=>this.finish(session,session.discard);
      recorder.start(1000);
      this.notify("Recording started · 30 seconds maximum.");
    }catch(error){
      if(this.recording){clearTimeout(this.recording.timer);this.recording=undefined;}
      stream?.getTracks().forEach(track=>track.stop());
      this.notify(error instanceof Error?error.message:"Could not start recording.");
    }
    this.changed();
  }
  private finish(session:Recording,discard:boolean){
    if(this.recording!==session||session.finishing)return;
    session.finishing=true;
    clearTimeout(session.timer);
    session.recorder.ondataavailable=null;session.recorder.onerror=null;session.recorder.onstop=null;
    if(session.recorder.state!=="inactive"){try{session.recorder.stop();}catch{/* Already stopped. */}}
    session.stream.getTracks().forEach(track=>track.stop());
    const blob=new Blob(session.chunks,{type:session.recorder.mimeType});
    // Keep the session busy until IndexedDB commits, so returning to menu cannot cut off a save.
    void (async()=>{
      try{
        if(discard||!blob.size)throw Error("Recording could not be saved.");
        await this.library.save("video",blob);
        this.notify("Video saved to camera gallery.");
      }catch(error){this.notify(error instanceof Error?error.message:"Could not save video.");}
      finally{if(this.recording===session)this.recording=undefined;this.changed();}
    })();
  }
  frame(source:HTMLCanvasElement,now:number,playing:boolean){
    if(this.screenshotPending){this.screenshotPending=false;void this.saveScreenshot(source);}
    if(this.recordPending&&playing)this.begin(source,now);
    const session=this.recording;
    if(!session||session.recorder.state!=="recording")return;
    if(!playing||now-session.started>=RECORDING_LIMIT_MS){this.stop();return;}
    if(now-session.lastFrame<1000/CAPTURE_FPS)return;
    try{session.context.drawImage(source,0,0,session.canvas.width,session.canvas.height);session.lastFrame=now;}
    catch{session.discard=true;this.stop();}
  }
}
