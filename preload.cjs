'use strict';
const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('bb',Object.freeze({
  request:(action,data={})=>ipcRenderer.invoke('bb:request',action,data),
  onState:(fn)=>{const h=(event,value)=>fn(value);ipcRenderer.on('bb:state',h);return ()=>ipcRenderer.removeListener('bb:state',h)}
}));
