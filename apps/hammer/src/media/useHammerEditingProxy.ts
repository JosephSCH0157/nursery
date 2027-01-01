import {useEffect,useState,useRef} from "react";
import type {HammerRawPlaybackSource} from "../editor/hammerCanonicalPlayback";

// Never redirect the audio, registration or export source to the picture proxy.
export function useHammerEditingProxy(workspace:string,episode:string,source:HammerRawPlaybackSource|null,playing:boolean) {
  const [ready,setReady]=useState<{key:string;url:string;durationSec:number}|null>(null);
  const media=source?.proxySource;
  const key=media ? JSON.stringify([workspace,episode,media.canonicalRecordingId,media.recordingRevisionId,media.sourceSha256]) : null;
  const latest=useRef(media);
  useEffect(()=>{latest.current=media;},[media]);
  useEffect(()=>{
    const media=latest.current;
    if(!key || !media)return;
    const control=new AbortController();
    let owned:string|undefined;
    void import("./hammerProxy").then(({loadEditingProxy})=>loadEditingProxy(workspace,episode,media,control.signal))
      .then(value=>{
        if(control.signal.aborted)URL.revokeObjectURL(value.url);
        else {owned=value.url;setReady({...value,key});}
      }).catch(()=>{/* Preserve the original preview on cancellation or unavailable capacity. */});
    return ()=>{
      control.abort();
      if(owned)URL.revokeObjectURL(owned);
      setReady(current=>current?.key===key?null:current);
    };
  },[workspace,episode,key]);
  const [displayed,setDisplayed]=useState<string|null>(null);
  useEffect(()=>{if(!playing)setDisplayed(ready?.url??null);},[playing,ready]);
  if(!ready || displayed!==ready.url || ready.key!==key || !source?.authority)return {source,url:null};
  return {source:{...source,authority:{...source.authority,durationSec:source.authority.durationSec??ready.durationSec}},url:ready.url};
}
