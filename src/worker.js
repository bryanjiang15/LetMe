import { analyze } from "./audio.js"
self.onmessage = ({ data }) => self.postMessage(analyze(...data))
