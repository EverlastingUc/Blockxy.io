import "./style.css";
import "./settings/settings.css";
import "./settings/toolkit.css";

/** Keep the interface usable on devices that cannot create a WebGL2 context. */
const canvas=document.createElement("canvas");
let supported=false;
try{
  const context=canvas.getContext("webgl2");
  supported=!!context;
  context?.getExtension("WEBGL_lose_context")?.loseContext();
}catch{/* Browser denied graphics access. */}
if(supported)void import("./main");
else void import("./menu-fallback");
