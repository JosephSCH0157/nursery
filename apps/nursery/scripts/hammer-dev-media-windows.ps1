# One bounded request from the trusted dev-server bridge. No client-selected
# executable, source evaluation, credentials, writes or directory mutation.
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Console]::OutputEncoding = New-Object Text.UTF8Encoding($false)
$headerSent = $false
$lease = $null
$exitCode = 0
# The non-inheritable handle stays open until this process actually exits. Its
# kill-on-close job contains Add-Type's compiler children, including a bridge
# cancellation before READY. Do not close it in finally while this process runs.
$compilerJob = [IntPtr]::Zero
function Denied {
  param([int]$statusCode = 403)
  [Console]::Out.WriteLine(('{"ok":false,"statusCode":' + $statusCode + ',"error":"media_access_denied"}'))
  [Console]::Out.Flush()
}
try {
  if ($PSVersionTable.PSVersion.Major -ne 5 -or $PSVersionTable.PSVersion.Minor -ne 1) { throw 'unsupported_host' }
  if ([IntPtr]::Size -ne 8) { throw 'unsupported_native_abi' }
  # Reflection.Emit declares only these fixed Win32 calls; no compiler or
  # request-controlled code is needed to establish the compiler's containment.
  $bootstrapName = New-Object Reflection.AssemblyName('ForgeHammerDevMediaJobBootstrap')
  $bootstrapAssembly = [AppDomain]::CurrentDomain.DefineDynamicAssembly($bootstrapName, [Reflection.Emit.AssemblyBuilderAccess]::Run)
  $bootstrapModule = $bootstrapAssembly.DefineDynamicModule('Native')
  $bootstrapBuilder = $bootstrapModule.DefineType('ForgeHammerDevMediaJobBootstrap.Native', [Reflection.TypeAttributes]'Public, Abstract, Sealed')
  $bootstrapMethods = @(
    @{ Name = 'CreateJobObjectW'; Result = [IntPtr]; Arguments = [Type[]]@([IntPtr], [string]) },
    @{ Name = 'SetInformationJobObject'; Result = [bool]; Arguments = [Type[]]@([IntPtr], [int], [IntPtr], [uint32]) },
    @{ Name = 'AssignProcessToJobObject'; Result = [bool]; Arguments = [Type[]]@([IntPtr], [IntPtr]) },
    @{ Name = 'CloseHandle'; Result = [bool]; Arguments = [Type[]]@([IntPtr]) }
  )
  foreach ($definition in $bootstrapMethods) {
    $method = $bootstrapBuilder.DefinePInvokeMethod($definition.Name, 'kernel32.dll',
      [Reflection.MethodAttributes]'Public, Static, PinvokeImpl', [Reflection.CallingConventions]::Standard,
      $definition.Result, $definition.Arguments, [Runtime.InteropServices.CallingConvention]::Winapi,
      [Runtime.InteropServices.CharSet]::Unicode)
    $method.SetImplementationFlags($method.GetMethodImplementationFlags() -bor [Reflection.MethodImplAttributes]::PreserveSig)
  }
  $bootstrap = $bootstrapBuilder.CreateType()
  $compilerJob = $bootstrap::CreateJobObjectW([IntPtr]::Zero, $null)
  if ($compilerJob -eq [IntPtr]::Zero) { throw 'compiler_containment_rejected' }
  $jobInformation = [Runtime.InteropServices.Marshal]::AllocHGlobal(144)
  try {
    [Runtime.InteropServices.Marshal]::Copy((New-Object byte[] 144), 0, $jobInformation, 144)
    # JOBOBJECT_EXTENDED_LIMIT_INFORMATION, x64: BasicLimitInformation.LimitFlags.
    [Runtime.InteropServices.Marshal]::WriteInt32($jobInformation, 16, 0x2000)
    if (-not $bootstrap::SetInformationJobObject($compilerJob, 9, $jobInformation, 144)) { throw 'compiler_containment_rejected' }
    if (-not $bootstrap::AssignProcessToJobObject($compilerJob, [IntPtr](-1))) { throw 'compiler_containment_rejected' }
  } catch {
    $null = $bootstrap::CloseHandle($compilerJob)
    $compilerJob = [IntPtr]::Zero
    throw
  } finally {
    [Runtime.InteropServices.Marshal]::FreeHGlobal($jobInformation)
  }
  Add-Type -ErrorAction Stop -WarningAction SilentlyContinue -TypeDefinition @'
using System;
using System.IO;
using System.Text;
using System.Text.RegularExpressions;
using System.Globalization;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using Microsoft.Win32.SafeHandles;

namespace ForgeHammerDevMedia {
  internal static class Native {
    internal const uint READ_ATTRIBUTES = 0x80, GENERIC_READ = 0x80000000;
    internal const uint SHARE_READ = 1, SHARE_WRITE = 2, OPEN_EXISTING = 3;
    internal const uint BACKUP_SEMANTICS = 0x02000000, OPEN_REPARSE_POINT = 0x00200000;
    internal const uint DIRECTORY = 0x10, REPARSE = 0x400, DISK = 1;
    [StructLayout(LayoutKind.Sequential)] internal struct FileTime { internal uint low, high; }
    [StructLayout(LayoutKind.Sequential)] internal struct Info {
      internal uint attributes;
      internal FileTime created, accessed, modified;
      internal uint volume, sizeHigh, sizeLow, links, idHigh, idLow;
    }
    [DllImport("kernel32.dll", CharSet=CharSet.Unicode, SetLastError=true, ExactSpelling=true)]
    internal static extern SafeFileHandle CreateFileW(string name, uint access, uint sharing, IntPtr security, uint creation, uint flags, IntPtr template);
    [DllImport("kernel32.dll", SetLastError=true, ExactSpelling=true)]
    [return: MarshalAs(UnmanagedType.Bool)] internal static extern bool GetFileInformationByHandle(SafeFileHandle handle, out Info info);
    [DllImport("kernel32.dll", SetLastError=true, ExactSpelling=true)] internal static extern uint GetFileType(SafeFileHandle handle);
    [DllImport("kernel32.dll", CharSet=CharSet.Unicode, SetLastError=true, ExactSpelling=true)]
    internal static extern uint GetFinalPathNameByHandleW(SafeFileHandle handle, StringBuilder path, uint length, uint flags);
  }
  public sealed class RootPin { public string path, volume, fileId; }
  public sealed class Approval { public bool ok = true; public RootPin root; }
  public sealed class Entry {
    public string media_id, name, extension, kind, local_relpath, transcript_sidecar_relpath, modified_at;
    public long byte_size;
  }
  public sealed class Listing { public bool ok = true; public string directory_abs; public List<Entry> files; }
  public sealed class StreamHeader {
    public bool ok = true;
    public int statusCode;
    public long size, start, end, length;
    public string contentType;
  }
  internal sealed class MissingDirectory : Exception { }
  public sealed class MissingFile : Exception { }
  public sealed class FileTooLarge : Exception { }
  internal sealed class Opened : IDisposable {
    internal SafeFileHandle handle;
    internal Native.Info info;
    internal string path;
    public void Dispose() { if (handle != null) { handle.Dispose(); handle = null; } }
  }
  internal sealed class RootContext : IDisposable {
    internal readonly List<Opened> directories = new List<Opened>();
    internal RootPin pin;
    internal string root;
    internal RootContext(string requested, RootPin expected) {
      root = Guard.Absolute(requested, false);
      if (expected != null) {
        if (!Guard.Same(Guard.Absolute(expected.path, false), root)) throw new UnauthorizedAccessException();
        uint volume; ulong fileId;
        if (!UInt32.TryParse(expected.volume, NumberStyles.None, CultureInfo.InvariantCulture, out volume) ||
            !UInt64.TryParse(expected.fileId, NumberStyles.None, CultureInfo.InvariantCulture, out fileId) ||
            volume.ToString(CultureInfo.InvariantCulture) != expected.volume || fileId.ToString(CultureInfo.InvariantCulture) != expected.fileId)
          throw new UnauthorizedAccessException();
      }
      try {
        string current = root.Substring(0, 3);
        AddDirectory(current);
        foreach (string part in root.Substring(3).Split('\\')) { current = Path.Combine(current, part); AddDirectory(current); }
        Opened leaf = directories[directories.Count - 1];
        root = leaf.path;
        pin = Guard.Pin(leaf);
        if (expected != null && (!Guard.Same(expected.path, pin.path) || expected.volume != pin.volume || expected.fileId != pin.fileId))
          throw new UnauthorizedAccessException();
      } catch { Dispose(); throw; }
    }
    internal void AddDirectory(string path) { directories.Add(Guard.Open(path, true, false)); }
    internal string Descend(string relative) {
      string current = root;
      if (relative.Length == 0) return current;
      foreach (string part in relative.Split('\\')) { current = Path.Combine(current, part); AddDirectory(current); }
      Verify();
      return directories[directories.Count - 1].path;
    }
    internal void Verify() {
      foreach (Opened directory in directories) Guard.Verify(directory, true);
      Opened approved = null;
      foreach (Opened directory in directories) if (Guard.Same(directory.path, root)) { approved = directory; break; }
      if (approved == null) throw new UnauthorizedAccessException();
      RootPin actual = Guard.Pin(approved);
      if (actual.volume != pin.volume || actual.fileId != pin.fileId || !Guard.Same(actual.path, pin.path)) throw new UnauthorizedAccessException();
    }
    public void Dispose() {
      for (int i = directories.Count - 1; i >= 0; i--) directories[i].Dispose();
      directories.Clear();
    }
  }
  public sealed class StreamSession : IDisposable {
    public StreamHeader header;
    private RootContext root;
    private Opened opened;
    private FileStream stream;
    internal StreamSession(RootContext rootContext, Opened file, StreamHeader metadata) {
      root = rootContext; opened = file; header = metadata;
      try {
        stream = new FileStream(file.handle, FileAccess.Read, 65536, false);
        if (stream.Length != metadata.size) throw new UnauthorizedAccessException();
        root.Verify(); Guard.Verify(file, false);
      } catch { Dispose(); throw; }
    }
    public void CopyBytes() {
      if (header.statusCode == 416 || header.length == 0) return;
      root.Verify(); Guard.Verify(opened, false);
      if (stream.Seek(header.start, SeekOrigin.Begin) != header.start) throw new IOException();
      Stream destination = Console.OpenStandardOutput();
      byte[] buffer = new byte[65536];
      long remaining = header.length;
      try {
        while (remaining > 0) {
          int read = stream.Read(buffer, 0, (int)Math.Min((long)buffer.Length, remaining));
          if (read <= 0) throw new IOException();
          destination.Write(buffer, 0, read); remaining -= read;
        }
        destination.Flush();
      } finally { Array.Clear(buffer, 0, buffer.Length); }
    }
    public void Dispose() {
      if (stream != null) { stream.Dispose(); stream = null; }
      if (opened != null) { opened.Dispose(); opened = null; }
      if (root != null) { root.Dispose(); root = null; }
    }
  }
  public static class Guard {
    private static readonly HashSet<string> Media = new HashSet<string>(new string[] { ".mp4", ".webm", ".mov", ".wav", ".mp3", ".m4a" }, StringComparer.OrdinalIgnoreCase);
    private static readonly string[] Sidecars = new string[] { ".json", ".srt", ".vtt", ".txt" };
    internal static bool Same(string a, string b) { return String.Equals(a, b, StringComparison.OrdinalIgnoreCase); }
    private static void Segment(string part) {
      if (String.IsNullOrEmpty(part) || part == "." || part == ".." || part.TrimEnd(' ', '.') != part ||
          part.IndexOfAny(new char[] { ':', '\\', '/', '\0', '\r', '\n', '*', '?', '"', '<', '>', '|' }) >= 0 ||
          Same(part, ".git") || Same(part, "forge-private-evidence") ||
          Regex.IsMatch(part, @"^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant))
        throw new UnauthorizedAccessException();
    }
    internal static string Absolute(string value, bool driveAllowed) {
      if (String.IsNullOrEmpty(value) || value.Length > 16000 || !Regex.IsMatch(value, @"^[A-Za-z]:[\\/]")) throw new UnauthorizedAccessException();
      string path = value.Replace('/', '\\');
      if (path.StartsWith(@"\\") || path.Substring(2).IndexOf(':') >= 0) throw new UnauthorizedAccessException();
      path = path.TrimEnd('\\');
      if (path.Length == 2) {
        if (!driveAllowed) throw new UnauthorizedAccessException();
        return path + "\\";
      }
      if (path.Length < 4 || path[2] != '\\') throw new UnauthorizedAccessException();
      foreach (string part in path.Substring(3).Split('\\')) Segment(part);
      string full = Path.GetFullPath(path);
      if (!Same(full, path)) throw new UnauthorizedAccessException();
      return full;
    }
    private static string Relative(string value, bool optional) {
      if (String.IsNullOrEmpty(value)) { if (optional) return ""; throw new UnauthorizedAccessException(); }
      if (value.Length > 16000 || value[0] == '/' || value[0] == '\\' || value.IndexOf(':') >= 0) throw new UnauthorizedAccessException();
      string relative = value.Replace('/', '\\');
      foreach (string part in relative.Split('\\')) Segment(part);
      return relative;
    }
    private static string FinalPath(SafeFileHandle handle) {
      StringBuilder buffer = new StringBuilder(512);
      uint length = Native.GetFinalPathNameByHandleW(handle, buffer, (uint)buffer.Capacity, 0);
      if (length == 0 || length > 32767) throw new UnauthorizedAccessException();
      if (length >= buffer.Capacity) {
        buffer = new StringBuilder((int)length + 1);
        length = Native.GetFinalPathNameByHandleW(handle, buffer, (uint)buffer.Capacity, 0);
        if (length == 0 || length >= buffer.Capacity) throw new UnauthorizedAccessException();
      }
      string value = buffer.ToString();
      if (value.StartsWith(@"\\?\UNC\", StringComparison.OrdinalIgnoreCase)) throw new UnauthorizedAccessException();
      if (value.StartsWith(@"\\?\", StringComparison.Ordinal)) value = value.Substring(4);
      return Absolute(value, true);
    }
    internal static void Verify(Opened opened, bool directory) {
      Native.Info current;
      if (Native.GetFileType(opened.handle) != Native.DISK || !Native.GetFileInformationByHandle(opened.handle, out current) ||
          (current.attributes & Native.REPARSE) != 0 || ((current.attributes & Native.DIRECTORY) != 0) != directory ||
          (!directory && current.links != 1) || !Same(FinalPath(opened.handle), opened.path) ||
          current.volume != opened.info.volume || current.idHigh != opened.info.idHigh || current.idLow != opened.info.idLow)
        throw new UnauthorizedAccessException();
    }
    internal static Opened Open(string path, bool directory, bool content) {
      path = Absolute(path, directory);
      SafeFileHandle handle = Native.CreateFileW(path, content ? Native.GENERIC_READ : Native.READ_ATTRIBUTES,
        directory ? Native.SHARE_READ | Native.SHARE_WRITE : Native.SHARE_READ, IntPtr.Zero, Native.OPEN_EXISTING,
        Native.OPEN_REPARSE_POINT | (directory ? Native.BACKUP_SEMANTICS : 0), IntPtr.Zero);
      if (handle.IsInvalid) {
        int error = Marshal.GetLastWin32Error(); handle.Dispose();
        if (directory && (error == 2 || error == 3)) throw new MissingDirectory();
        if (!directory && (error == 2 || error == 3)) throw new MissingFile();
        throw new UnauthorizedAccessException();
      }
      try {
        Native.Info info;
        if (Native.GetFileType(handle) != Native.DISK || !Native.GetFileInformationByHandle(handle, out info) ||
            (info.attributes & Native.REPARSE) != 0 || ((info.attributes & Native.DIRECTORY) != 0) != directory ||
            (!directory && info.links != 1)) throw new UnauthorizedAccessException();
        string actual = FinalPath(handle);
        if (!Same(actual, path)) throw new UnauthorizedAccessException();
        return new Opened { handle = handle, info = info, path = actual };
      } catch { handle.Dispose(); throw; }
    }
    internal static RootPin Pin(Opened opened) {
      return new RootPin { path = opened.path, volume = opened.info.volume.ToString(CultureInfo.InvariantCulture),
        fileId = (((ulong)opened.info.idHigh << 32) | opened.info.idLow).ToString(CultureInfo.InvariantCulture) };
    }
    private static string Under(string root, string file) {
      string prefix = root + "\\";
      if (!file.StartsWith(prefix, StringComparison.OrdinalIgnoreCase)) throw new UnauthorizedAccessException();
      return file.Substring(prefix.Length).Replace('\\', '/');
    }
    private static long Size(Opened file) {
      ulong size = ((ulong)file.info.sizeHigh << 32) | file.info.sizeLow;
      if (size > Int64.MaxValue) throw new UnauthorizedAccessException();
      return (long)size;
    }
    private static string Modified(Opened file) {
      long stamp = checked((long)(((ulong)file.info.modified.high << 32) | file.info.modified.low));
      return DateTime.FromFileTimeUtc(stamp).ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'", CultureInfo.InvariantCulture);
    }
    private static string ContentType(string extension, bool asset) {
      if (asset) {
        switch (extension.ToLowerInvariant()) {
          case ".html": return "text/html; charset=utf-8";
          case ".css": return "text/css; charset=utf-8";
          case ".js": case ".mjs": return "text/javascript; charset=utf-8";
          case ".json": case ".map": return "application/json; charset=utf-8";
          case ".ico": return "image/x-icon";
          case ".jpeg": case ".jpg": return "image/jpeg";
          case ".png": return "image/png";
          case ".svg": return "image/svg+xml";
          case ".gif": return "image/gif";
          case ".webp": return "image/webp";
          case ".avif": return "image/avif";
          case ".txt": return "text/plain; charset=utf-8";
          case ".webmanifest": return "application/manifest+json; charset=utf-8";
          case ".xml": return "application/xml; charset=utf-8";
          case ".wasm": return "application/wasm";
          case ".woff": return "font/woff";
          case ".woff2": return "font/woff2";
          case ".ttf": return "font/ttf";
          case ".otf": return "font/otf";
          case ".ogg": case ".oga": return "audio/ogg";
        }
      }
      switch (extension.ToLowerInvariant()) {
        case ".mp4": return "video/mp4"; case ".webm": return "video/webm"; case ".mov": return "video/quicktime";
        case ".wav": return "audio/wav"; case ".mp3": return "audio/mpeg"; case ".m4a": return "audio/mp4";
        default: throw new UnauthorizedAccessException();
      }
    }
    public static Approval Approve(string requested) {
      Absolute(requested, false);
      using (RootContext root = new RootContext(requested, null)) { root.Verify(); return new Approval { root = root.pin }; }
    }
    public static Listing List(string requested, RootPin expected, string folder) {
      Absolute(requested, false);
      string relative = Relative(folder, true);
      if (expected == null) throw new UnauthorizedAccessException();
      using (RootContext root = new RootContext(requested, expected)) {
        string directory;
        if (relative.Length != 0) directory = root.Descend(relative);
        else {
          try { directory = root.Descend("recordings"); }
          catch (MissingDirectory) { directory = root.root; root.Verify(); }
        }
        Dictionary<string, string> names = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        foreach (string candidate in Directory.EnumerateFileSystemEntries(directory)) {
          string name = Path.GetFileName(candidate);
          try { Segment(name); names[name] = candidate; } catch { }
        }
        List<Entry> files = new List<Entry>();
        foreach (KeyValuePair<string, string> pair in names) {
          string extension = Path.GetExtension(pair.Key).ToLowerInvariant();
          if (!Media.Contains(extension)) continue;
          try {
            using (Opened file = Open(pair.Value, false, false)) {
              root.Verify(); Verify(file, false);
              string relpath = Under(root.root, file.path), sidecar = null;
              string stem = Path.GetFileNameWithoutExtension(pair.Key);
              foreach (string sideExtension in Sidecars) {
                string candidate;
                if (!names.TryGetValue(stem + sideExtension, out candidate)) continue;
                try {
                  using (Opened side = Open(candidate, false, false)) { root.Verify(); Verify(side, false); sidecar = Under(root.root, side.path); }
                  break;
                } catch { }
              }
              string slug = Regex.Replace(relpath, "[^a-zA-Z0-9]+", "_").Trim('_').ToLowerInvariant();
              files.Add(new Entry { media_id = "dev_media_" + (slug.Length == 0 ? "recording" : slug), name = pair.Key, extension = extension,
                kind = extension == ".wav" || extension == ".mp3" || extension == ".m4a" ? "recording_audio" : "recording_video",
                local_relpath = relpath, transcript_sidecar_relpath = sidecar, byte_size = Size(file), modified_at = Modified(file) });
            }
          } catch { }
        }
        root.Verify();
        files.Sort(delegate(Entry a, Entry b) { int changed = String.CompareOrdinal(b.modified_at, a.modified_at); return changed != 0 ? changed : StringComparer.OrdinalIgnoreCase.Compare(a.name, b.name); });
        return new Listing { directory_abs = directory, files = files };
      }
    }
    private static StreamHeader Range(string range, bool rangeProvided, long size, string type) {
      StreamHeader result = new StreamHeader { statusCode = 200, size = size, start = 0, end = size - 1, length = size, contentType = type };
      if (!rangeProvided) return result;
      Match match = Regex.Match(range, @"\Abytes=([0-9]*)-([0-9]*)\z", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
      long start, end;
      if (!match.Success || size == 0 || (match.Groups[1].Length == 0 && match.Groups[2].Length == 0)) { result.statusCode = 416; result.length = 0; return result; }
      if (match.Groups[1].Length == 0) {
        long suffix;
        if (!Int64.TryParse(match.Groups[2].Value, NumberStyles.None, CultureInfo.InvariantCulture, out suffix) || suffix <= 0) { result.statusCode = 416; result.length = 0; return result; }
        start = size - Math.Min(size, suffix); end = size - 1;
      } else {
        if (!Int64.TryParse(match.Groups[1].Value, NumberStyles.None, CultureInfo.InvariantCulture, out start) || start < 0 || start >= size) { result.statusCode = 416; result.length = 0; return result; }
        if (match.Groups[2].Length == 0) end = size - 1;
        else if (!Int64.TryParse(match.Groups[2].Value, NumberStyles.None, CultureInfo.InvariantCulture, out end) || end < start) { result.statusCode = 416; result.length = 0; return result; }
        end = Math.Min(end, size - 1);
      }
      result.statusCode = 206; result.start = start; result.end = end; result.length = checked(end - start + 1); return result;
    }
    public static StreamSession Stream(string requested, RootPin expected, string relativePath, string range, bool rangeProvided, bool asset, long maximumBytes) {
      string rootPath = Absolute(requested, false), relative = Relative(relativePath, false);
      string extension = Path.GetExtension(relative).ToLowerInvariant();
      string contentType = ContentType(extension, asset);
      if ((!asset && !Media.Contains(extension)) || expected == null || maximumBytes < 0 || maximumBytes > 268435456) throw new UnauthorizedAccessException();
      RootContext root = null; Opened file = null;
      try {
        root = new RootContext(rootPath, expected);
        int separator = relative.LastIndexOf('\\');
        string parent = separator >= 0 ? root.Descend(relative.Substring(0, separator)) : root.root;
        string name = separator >= 0 ? relative.Substring(separator + 1) : relative;
        file = Open(Path.Combine(parent, name), false, true);
        root.Verify(); Verify(file, false); Under(root.root, file.path);
        long size = Size(file);
        if (maximumBytes > 0 && size > maximumBytes) throw new FileTooLarge();
        return new StreamSession(root, file, Range(range, rangeProvided, size, contentType));
      } catch { if (file != null) file.Dispose(); if (root != null) root.Dispose(); throw; }
    }
  }
}
'@
  [Console]::Out.WriteLine('{"ready":true}')
  [Console]::Out.Flush()
  $inputStream = [Console]::OpenStandardInput()
  $memory = New-Object IO.MemoryStream
  $chunk = New-Object byte[] 4096
  $deadline = [DateTime]::UtcNow.AddSeconds(5)
  try {
    while ($true) {
      $left = [int]($deadline - [DateTime]::UtcNow).TotalMilliseconds
      if ($left -le 0) { throw 'input_deadline' }
      $read = $inputStream.ReadAsync($chunk, 0, $chunk.Length)
      if (-not $read.Wait($left)) { throw 'input_deadline' }
      $count = $read.Result
      if ($count -eq 0) { break }
      if ($memory.Length + $count -gt 16384) { throw 'input_bound' }
      $memory.Write($chunk, 0, $count)
    }
    if ($memory.Length -eq 0) { throw 'input_missing' }
    $decoder = New-Object Text.UTF8Encoding($false, $true)
    $request = $decoder.GetString($memory.ToArray()) | ConvertFrom-Json
  } finally {
    $memory.Dispose()
    [Array]::Clear($chunk, 0, $chunk.Length)
  }
  if ($null -eq $request -or $request -isnot [pscustomobject] -or $request -is [Array]) { throw 'request_shape' }
  $fields = @($request.PSObject.Properties.Name)
  foreach ($field in $fields) { if ($field -cnotin @('action', 'root', 'pin', 'folder', 'relativePath', 'range', 'policy', 'maximumBytes')) { throw 'request_field' } }
  if ($fields -cnotcontains 'action' -or $fields -cnotcontains 'root' -or $request.action -isnot [string] -or $request.root -isnot [string]) { throw 'request_field' }
  $pin = $null
  if ($fields -ccontains 'pin') {
    if ($null -eq $request.pin -or $request.pin -isnot [pscustomobject] -or @($request.pin.PSObject.Properties.Name).Count -ne 3) { throw 'pin_shape' }
    foreach ($field in @($request.pin.PSObject.Properties.Name)) { if ($field -cnotin @('path', 'volume', 'fileId') -or $request.pin.$field -isnot [string]) { throw 'pin_field' } }
    $pin = New-Object ForgeHammerDevMedia.RootPin
    $pin.path = $request.pin.path; $pin.volume = $request.pin.volume; $pin.fileId = $request.pin.fileId
  }
  switch -CaseSensitive ($request.action) {
    'approve' {
      if ($fields.Count -ne 2) { throw 'approve_shape' }
      $value = [ForgeHammerDevMedia.Guard]::Approve($request.root)
      [Console]::Out.WriteLine(($value | ConvertTo-Json -Compress -Depth 5)); [Console]::Out.Flush()
    }
    'list' {
      if ($null -eq $pin -or $fields -ccontains 'range' -or $fields -ccontains 'relativePath' -or $fields -ccontains 'policy' -or $fields -ccontains 'maximumBytes') { throw 'list_shape' }
      $folder = $null
      if ($fields -ccontains 'folder') { if ($null -ne $request.folder -and $request.folder -isnot [string]) { throw 'folder_shape' }; $folder = $request.folder }
      $value = [ForgeHammerDevMedia.Guard]::List($request.root, $pin, $folder)
      [Console]::Out.WriteLine(($value | ConvertTo-Json -Compress -Depth 6)); [Console]::Out.Flush()
    }
    { $_ -ceq 'stream' -or $_ -ceq 'read' } {
      if ($null -eq $pin -or $fields -cnotcontains 'relativePath' -or $request.relativePath -isnot [string] -or $fields -ccontains 'folder') { throw 'stream_shape' }
      $range = $null
      if ($fields -ccontains 'range') { if ($null -ne $request.range -and $request.range -isnot [string]) { throw 'range_shape' }; $range = $request.range }
      if ($request.action -ceq 'read' -and $fields -ccontains 'range') { throw 'read_range' }
      $asset = $false
      if ($fields -ccontains 'policy') { if ($request.policy -cne 'asset') { throw 'asset_policy' }; $asset = $true }
      $maximumBytes = [long]0
      if ($fields -ccontains 'maximumBytes') {
        if ($request.maximumBytes -isnot [int] -and $request.maximumBytes -isnot [long]) { throw 'size_shape' }
        $maximumBytes = [long]$request.maximumBytes
        if ($maximumBytes -le 0 -or $maximumBytes -gt 268435456) { throw 'size_bound' }
      } elseif ($request.action -ceq 'read' -or $asset) { throw 'size_required' }
      # PowerShell binds null to an empty C# string. Carry absence separately so
      # a genuinely supplied empty Range remains an invalid range.
      $lease = [ForgeHammerDevMedia.Guard]::Stream($request.root, $pin, $request.relativePath, $range, ($null -ne $range), $asset, $maximumBytes)
      $headerSent = $true
      [Console]::Out.WriteLine(($lease.header | ConvertTo-Json -Compress -Depth 3)); [Console]::Out.Flush()
      $lease.CopyBytes()
    }
    default { throw 'action_rejected' }
  }
} catch {
  $exitCode = 1
  if (-not $headerSent) {
    try {
      $failure = $_.Exception
      while ($null -ne $failure.InnerException) { $failure = $failure.InnerException }
      $status = 403
      if ($failure.GetType().FullName -ceq 'ForgeHammerDevMedia.FileTooLarge') { $status = 413 }
      elseif ($failure.GetType().FullName -cin @('ForgeHammerDevMedia.MissingFile', 'ForgeHammerDevMedia.MissingDirectory')) { $status = 404 }
      Denied $status
    } catch { }
  }
} finally {
  if ($null -ne $lease) { try { $lease.Dispose() } catch { $exitCode = 1 } }
}
exit $exitCode
