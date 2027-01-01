// A range at a program boundary fades in or out. An interior range fades
// through silence. Never shorten the program or overlap removed dialogue.
export type AudioFade = {start:number;end:number;curve:"linear"|"log"};

export function checkFades(value:unknown): AudioFade[] {
  if (!Array.isArray(value) || value.length>1000) throw Error("Invalid audio fades");
  return value.map(({start,end,curve})=>{
    if (!Number.isFinite(start) || start < 0 || !Number.isFinite(end) || end-start < .0005
      || (curve !== "linear" && curve !== "log")) throw Error("Invalid audio fade");
    return {start,end,curve};
  });
}

function direction(f:AudioFade,length:number) {
  return f.start === 0 ? "in" : Math.abs(f.end-length)<.0005 ? "out" : "through";
}

export function fadeGain(f:AudioFade,t:number,length:number) {
  if (f.end<=f.start || t < f.start || t > f.end) return 1;
  const x = (t-f.start)/(f.end-f.start);
  const d = direction(f,length);
  const y = d === "in" ? x : d === "out" ? 1-x : Math.abs(1-2*x);
  return f.curve === "log" ? Math.log10(1+9*y) : y;
}

export function fadeFilters(input:AudioFade[],length:number) {
  return checkFades(input).map(f=>{
    if (f.end > length+.0005) throw Error("Audio fade exceeds available program");
    const d = direction(f,length);
    const x = "((t-"+f.start+")/"+(f.end-f.start)+")";
    const gain = d==="in" ? x : d==="out" ? "1-"+x : "abs(1-2*"+x+")";
    const value = f.curve === "log" ? "(log(1+9*("+gain+"))/log(10))" : gain;
    const weight = "if(between(t,"+f.start+","+f.end+"),"+value+",1)";
    return "aformat=channel_layouts=stereo,aeval=exprs='val(0)*"+weight+"|val(1)*"+weight+"':c=stereo";
  });
}
