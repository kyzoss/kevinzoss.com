// Ready Ask: runs the WebLLM engine off the main thread so the page stays responsive.
// web-llm.js is the vendored @mlc-ai/web-llm 0.2.89 build (Apache 2.0, see LICENSE.txt).
import { WebWorkerMLCEngineHandler } from "./web-llm.js";
const handler = new WebWorkerMLCEngineHandler();
self.onmessage = (msg) => { handler.onmessage(msg); };
