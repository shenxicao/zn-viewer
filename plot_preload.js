const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('graph',{
  receive:fn=>ipcRenderer.on('zn:data',(_,data)=>fn(data)),
  save:(format,data)=>ipcRenderer.invoke('zn:graph-export',format,data),
  seek:t=>ipcRenderer.send('zn:seek',t)
});
