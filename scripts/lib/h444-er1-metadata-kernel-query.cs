// Fixed metadata-only query verifier. Compile as x64 WINDOWS GUI, never console.
// No Console, file-path, network, process-enumeration or process-control API.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Security.Principal;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using Microsoft.Win32;
using Microsoft.Win32.SafeHandles;

namespace Forge.H444 {
internal sealed class QueryRequest {
  internal int NodePid, BrokerPid, MaximumMilliseconds;
  internal bool GeneratedDiagnostic;
  internal DateTimeOffset WorkStopsAt, CleanupNotAfter;
}

internal static class MetadataKernelQuery {
  const int MaximumInputBytes=2048, MaximumOutputBytes=4096;
  static readonly Stopwatch Clock=Stopwatch.StartNew();
  static readonly CultureInfo Invariant=CultureInfo.InvariantCulture;
  static readonly UTF8Encoding Utf8=new UTF8Encoding(false,true);
  static QueryRequest Request;
  static string Phase="INPUT";
  static uint Flags, ActiveLimit; static ulong Memory;
  static bool LimitsObserved, ProcessSetObserved, QuerySucceeded;
  static bool OutputStarted;
  static uint Assigned, Listed;
  static readonly List<long> Ids=new List<long>();
  static readonly List<long> PartialIds=new List<long>();
  static int RejectedPrefixSlots;
  static bool? NodePresent, VerifierPresent;
  static uint OwnPid;

  [DllImport("kernel32.dll")] static extern IntPtr GetStdHandle(int kind);
  [DllImport("kernel32.dll")] static extern uint GetFileType(IntPtr handle);
  [DllImport("kernel32.dll")] static extern uint GetCurrentProcessId();
  [DllImport("kernel32.dll")] static extern IntPtr GetConsoleWindow();
  [DllImport("kernel32.dll",SetLastError=true)]
  [return:MarshalAs(UnmanagedType.Bool)]
  static extern bool IsProcessInJob(IntPtr process,IntPtr job,out int member);
  [DllImport("kernel32.dll",SetLastError=true)]
  [return:MarshalAs(UnmanagedType.Bool)]
  static extern bool QueryInformationJobObject(IntPtr job,int kind,IntPtr data,uint bytes,IntPtr returned);

  static void Require(bool value){if(!value)throw new InvalidOperationException("METADATA_QUERY_HOLD");}
  static string Stamp(){return DateTime.UtcNow.ToString("o",Invariant);}
  static bool WorkAllowed(){return Request!=null && Clock.ElapsedMilliseconds<Request.MaximumMilliseconds-1000 && DateTimeOffset.UtcNow<Request.WorkStopsAt;}
  static void Check(){Require(WorkAllowed());}
  static bool RecordingAllowed(){return Clock.ElapsedMilliseconds<(Request==null?9000:Request.MaximumMilliseconds) && (Request==null || DateTimeOffset.UtcNow<Request.CleanupNotAfter);}
  static FileStream StandardPipe(int kind,FileAccess access){
    IntPtr handle=GetStdHandle(kind);
    Require(handle!=IntPtr.Zero && handle!=new IntPtr(-1) && GetFileType(handle)==3);
    return new FileStream(new SafeFileHandle(handle,false),access,4096,false);
  }
  static string ReadInput(){
    using(FileStream input=StandardPipe(-10,FileAccess.Read))
    using(MemoryStream collected=new MemoryStream()){
      byte[] part=new byte[256];
      try{while(true){
        int left=(int)Math.Max(0,8000-Clock.ElapsedMilliseconds);Require(left>0);
        Task<int> read=input.ReadAsync(part,0,part.Length);Require(read.Wait(left));
        int count=read.Result;if(count==0)break;
        Require(collected.Length+count<=MaximumInputBytes);collected.Write(part,0,count);
      }Require(collected.Length>0);return Utf8.GetString(collected.ToArray());}
      finally{Array.Clear(part,0,part.Length);}
    }
  }

  // This closed flat grammar accepts six literal keys only. No escapes,
  // duplicate members, nested values, floating point or executable input.
  static Dictionary<string,string> FlatObject(string text){
    Dictionary<string,string> values=new Dictionary<string,string>(StringComparer.Ordinal);
    int position=0;Skip(text,ref position);Require(Take(text,ref position,'{'));
    while(true){
      Skip(text,ref position);Require(position<text.Length && text[position]=='"');
      string key=Quoted(text,ref position);Require(!values.ContainsKey(key));
      Require(key=="nodePid" || key=="brokerPid" || key=="generatedDiagnostic" || key=="workStopsAt" || key=="cleanupNotAfter" || key=="maximumMilliseconds");
      Skip(text,ref position);Require(Take(text,ref position,':'));Skip(text,ref position);
      string value;
      if(key=="workStopsAt" || key=="cleanupNotAfter")value=Quoted(text,ref position);
      else {int start=position;while(position<text.Length && (Char.IsDigit(text[position]) || text[position]>='a'&&text[position]<='z'))position++;Require(position>start);value=text.Substring(start,position-start);}
      values.Add(key,value);Skip(text,ref position);Require(position<text.Length);
      if(Take(text,ref position,'}'))break;Require(Take(text,ref position,','));
    }
    Skip(text,ref position);Require(position==text.Length && values.Count==6);return values;
  }
  static void Skip(string text,ref int p){while(p<text.Length && (text[p]==' '||text[p]=='\t'||text[p]=='\r'||text[p]=='\n'))p++;}
  static bool Take(string text,ref int p,char c){if(p>=text.Length||text[p]!=c)return false;p++;return true;}
  static string Quoted(string text,ref int p){
    Require(Take(text,ref p,'"'));int start=p;
    while(p<text.Length && text[p]!='"'){Require(text[p]>=32 && text[p]<=126 && text[p]!='\\');p++;}
    Require(p<text.Length);string value=text.Substring(start,p-start);p++;Require(value.Length>0&&value.Length<=64);return value;
  }
  static int Positive(string text){Require(Regex.IsMatch(text,"^[1-9][0-9]{0,9}$",RegexOptions.CultureInvariant));int value;Require(Int32.TryParse(text,NumberStyles.None,Invariant,out value)&&value>0);return value;}
  static DateTimeOffset Utc(string text){
    Require(Regex.IsMatch(text,"^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\\.[0-9]{1,7})?Z$",RegexOptions.CultureInvariant));
    DateTimeOffset value;Require(DateTimeOffset.TryParseExact(text,new[]{"yyyy-MM-dd'T'HH:mm:ss'Z'","yyyy-MM-dd'T'HH:mm:ss.FFFFFFF'Z'"},Invariant,DateTimeStyles.AssumeUniversal|DateTimeStyles.AdjustToUniversal,out value));return value;
  }
  static QueryRequest Parse(string text){
    Dictionary<string,string> v=FlatObject(text);QueryRequest r=new QueryRequest();
    r.NodePid=Positive(v["nodePid"]);r.BrokerPid=Positive(v["brokerPid"]);Require(r.NodePid!=r.BrokerPid);
    Require(v["generatedDiagnostic"]=="true"||v["generatedDiagnostic"]=="false");r.GeneratedDiagnostic=v["generatedDiagnostic"]=="true";
    r.WorkStopsAt=Utc(v["workStopsAt"]);r.CleanupNotAfter=Utc(v["cleanupNotAfter"]);r.MaximumMilliseconds=Positive(v["maximumMilliseconds"]);
    Require(r.MaximumMilliseconds>1000&&r.MaximumMilliseconds<=9000);
    Require((r.CleanupNotAfter-r.WorkStopsAt).Ticks==TimeSpan.TicksPerSecond && DateTimeOffset.UtcNow<r.WorkStopsAt);
    Require((r.CleanupNotAfter-DateTimeOffset.UtcNow).TotalMilliseconds<=r.MaximumMilliseconds);
    return r;
  }

  static IntPtr Query(int kind,int bytes){
    Check();IntPtr data=Marshal.AllocHGlobal(bytes);
    byte[] zero=new byte[bytes];Marshal.Copy(zero,0,data,bytes);
    if(!QueryInformationJobObject(IntPtr.Zero,kind,data,(uint)bytes,IntPtr.Zero)){Marshal.FreeHGlobal(data);throw new InvalidOperationException("METADATA_QUERY_HOLD");}
    return data;
  }
  static uint U32(IntPtr p,int offset){return unchecked((uint)Marshal.ReadInt32(p,offset));}
  static ulong U64(IntPtr p,int offset){return unchecked((ulong)Marshal.ReadInt64(p,offset));}
  static void Observe(){
    OwnPid=GetCurrentProcessId();Require(OwnPid>0&&OwnPid<=Int32.MaxValue&&OwnPid!=(uint)Request.NodePid&&OwnPid!=(uint)Request.BrokerPid);
    Phase="CONSOLE";Check();Require(IntPtr.Size==8 && GetConsoleWindow()==IntPtr.Zero);
    Phase="MEMBERSHIP";Check();int member;Require(IsProcessInJob(new IntPtr(-1),IntPtr.Zero,out member)&&member==1);
    Phase="LIMITS";IntPtr p=Query(9,144);
    try{Flags=U32(p,16);ActiveLimit=U32(p,40);Memory=U64(p,120);LimitsObserved=true;Require(Flags==8712&&ActiveLimit==4&&Memory==1073741824UL);}
    finally{Marshal.FreeHGlobal(p);}
    Phase="CPU";p=Query(15,8);
    try{uint expected=(uint)Math.Min(10000,Math.Floor(30000.0/Environment.ProcessorCount));Require(U32(p,0)==5&&U32(p,4)==expected);}
    finally{Marshal.FreeHGlobal(p);}
    Phase="PIDS";Check();p=Marshal.AllocHGlobal(40);
    try{
      Marshal.Copy(new byte[40],0,p,40);QuerySucceeded=QueryInformationJobObject(IntPtr.Zero,3,p,40,IntPtr.Zero);
      Assigned=U32(p,0);Listed=U32(p,4);ProcessSetObserved=true;
      if(Request.GeneratedDiagnostic && Listed<=4){List<long> seen=new List<long>();for(int i=0;i<(int)Listed;i++){long id=Marshal.ReadInt64(p,8+i*8);if(id>0&&id<=Int32.MaxValue&&!seen.Contains(id)){seen.Add(id);PartialIds.Add(id);}else RejectedPrefixSlots++;}}
      Require(QuerySucceeded&&Assigned>=3&&Assigned<=4&&Listed>=3&&Listed<=4&&Assigned==Listed);
      for(int i=0;i<(int)Listed;i++){long id=Marshal.ReadInt64(p,8+i*8);Require(id>0&&id<=Int32.MaxValue&&!Ids.Contains(id));Ids.Add(id);}
      NodePresent=Ids.Contains(Request.NodePid);VerifierPresent=Ids.Contains(OwnPid);
      Require(NodePresent==true&&VerifierPresent==true&&Ids.Contains(Request.BrokerPid));
    }finally{Marshal.FreeHGlobal(p);}
    Phase="CONTEXT";Check();
  }
  static string Hash(string value){using(SHA256 hash=SHA256.Create()){byte[] digest=hash.ComputeHash(Utf8.GetBytes(value));StringBuilder s=new StringBuilder(64);foreach(byte b in digest)s.Append(b.ToString("x2",Invariant));return s.ToString();}}
  static string Context(){
    string sid;using(WindowsIdentity identity=WindowsIdentity.GetCurrent()){Require(identity.User!=null);sid=identity.User.Value;}
    string guid;using(RegistryKey key=Registry.LocalMachine.OpenSubKey("SOFTWARE\\Microsoft\\Cryptography",false)){Require(key!=null);guid=key.GetValue("MachineGuid",null,RegistryValueOptions.DoNotExpandEnvironmentNames) as string;}
    Require(!String.IsNullOrEmpty(guid));Check();return "{\"accountContextSha256\":\""+Hash("forge.h444-er1-account-context.v1\0"+sid)+"\",\"hostContextSha256\":\""+Hash("forge.h444-er1-host-context.v1\0"+guid+"\0"+Environment.MachineName)+"\"}";
  }
  static string Numbers(List<long> values){StringBuilder s=new StringBuilder("[");for(int i=0;i<values.Count;i++){if(i>0)s.Append(',');s.Append(values[i].ToString(Invariant));}return s.Append(']').ToString();}
  static string NullableBool(bool? value){return value.HasValue?(value.Value?"true":"false"):"null";}
  static string Diagnostic(){
    string limits=LimitsObserved?"{\"jobFlags\":"+Flags.ToString(Invariant)+",\"activeProcessLimit\":"+ActiveLimit.ToString(Invariant)+",\"jobMemoryBytes\":\""+Memory.ToString(Invariant)+"\"}":"null";
    string set="null";
    if(ProcessSetObserved){StringBuilder partial=new StringBuilder("[");for(int i=0;i<PartialIds.Count;i++){if(i>0)partial.Append(',');partial.Append("{\"pid\":").Append(PartialIds[i].ToString(Invariant)).Append(",\"nameClass\":\"UNAVAILABLE\",\"startedAt\":null,\"observedAt\":\"").Append(Stamp()).Append("\"}");}partial.Append(']');set="{\"querySucceeded\":"+(QuerySucceeded?"true":"false")+",\"assignedCount\":"+Assigned.ToString(Invariant)+",\"listedCount\":"+Listed.ToString(Invariant)+",\"nodePresent\":"+NullableBool(NodePresent)+",\"verifierPresent\":"+NullableBool(VerifierPresent)+",\"expectedNodePid\":"+Request.NodePid.ToString(Invariant)+",\"actualVerifierPid\":"+OwnPid.ToString(Invariant)+",\"ids\":"+Numbers(Ids)+",\"partialPrefix\":"+partial+",\"rejectedPrefixSlots\":"+RejectedPrefixSlots.ToString(Invariant)+"}";}
    return "{\"schema\":\"forge.h444-er1.generated-kernel-phase-hold.v1\",\"phase\":\""+Phase+"\",\"nodePidType\":\"INT32\",\"observedLimits\":"+limits+",\"observedProcessSet\":"+set+",\"verified\":false,\"observedAt\":\""+Stamp()+"\"}";
  }
  static void Write(string json){
    Require(RecordingAllowed());byte[] bytes=Utf8.GetBytes(json);Require(bytes.Length>0&&bytes.Length<=MaximumOutputBytes);
    OutputStarted=true;try{using(FileStream output=StandardPipe(-11,FileAccess.Write)){output.Write(bytes,0,bytes.Length);output.Flush();}}finally{Array.Clear(bytes,0,bytes.Length);}
  }
  static int Main(){
    try{
      Request=Parse(ReadInput());Check();Observe();string context=Context();Check();
      string proof="{\"schema\":\"forge.h444-er1.metadata-kernel-context.v1\",\"verified\":true,\"nodePid\":"+Request.NodePid.ToString(Invariant)+",\"brokerPid\":"+Request.BrokerPid.ToString(Invariant)+",\"verifierPid\":"+OwnPid.ToString(Invariant)+",\"processIds\":"+Numbers(Ids)+",\"jobFlags\":8712,\"jobMemoryBytes\":1073741824,\"activeProcessLimit\":4,\"maximumLogicalCpus\":3,\"consoleFree\":true,\"context\":"+context+",\"observedAt\":\""+Stamp()+"\"}";
      Phase="OUTPUT";Check();Write(proof);return WorkAllowed()?0:1;
    }catch{
      try{if(!OutputStarted&&RecordingAllowed())Write(Request!=null&&Request.GeneratedDiagnostic?Diagnostic():"{\"schema\":\"forge.h444-er1.metadata-query-hold.v1\",\"verified\":false}");}catch{}
      return 1;
    }
  }
}
}
