import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";

const pwsh = process.platform === "win32"
  ? "C:\\Program Files\\PowerShell\\7\\pwsh.exe"
  : "/mnt/c/Program Files/PowerShell/7/pwsh.exe";
const repo = "D:\\nursery\\nursery";
const resolver = `${repo}\\scripts\\lib\\forge-node-runtime.ps1`;
const windowsPathWithoutNode = "C:\\Windows\\System32;C:\\Program Files\\Git\\cmd";
const run = (command) => execFileSync(pwsh, ["-NoProfile", "-Command", command], { encoding: "utf8" }).trim();

test("resolves the repository-pinned Volta runtime when Node is absent from inherited PATH", () => {
  const output = run(`$env:PATH='${windowsPathWithoutNode}'; . '${resolver}'; $node=Resolve-ForgeNodeExecutable -RepositoryRoot '${repo}'; $result=Invoke-ForgeNode -RepositoryRoot '${repo}' -Executable $node -Arguments @('--version'); [pscustomobject]@{path=$node;version=$result.StandardOutput.Trim()}|ConvertTo-Json -Compress`);
  const value = JSON.parse(output);
  assert.equal(value.version, "v20.20.0");
  assert.match(value.path, /node\.exe$/i);
  assert.doesNotMatch(value.path, /scripts[\\/]fixtures|node_modules/i);
});

test("fails clearly when no approved runtime source is available", () => {
  const output = run(`$env:PATH='${windowsPathWithoutNode}'; . '${resolver}'; try { Resolve-ForgeNodeExecutable -RepositoryRoot '${repo}' -SkipPathLookup -SkipVoltaFallback; exit 2 } catch { $_.Exception.Message }`);
  assert.match(output, /Approved repository Node runtime v20\.20\.0 is unavailable/);
});

test("nested frozen-evidence verification succeeds with Node absent from PATH", () => {
  const output = run(`$env:PATH='${windowsPathWithoutNode}'; $raw=& '${repo}\\scripts\\invoke-frozen-git-evidence.ps1' -RepositoryRoot '${repo}' -Scope historical; $value=$raw|ConvertFrom-Json; [pscustomobject]@{ok=$value.ok;commit=$value.certifiedSourceCommit;count=$value.fileCount}|ConvertTo-Json -Compress`);
  const value = JSON.parse(output);
  assert.equal(value.ok, true);
  assert.equal(value.commit, "87524f872e76f24de631d1cbf58580674c9df2a9");
  assert.ok(value.count > 0);
});

test("an available exact pinned PATH binary avoids optional Volta discovery", () => {
  const taskNode = process.execPath.replaceAll("'", "''");
  const taskDirectory = taskNode.slice(0, taskNode.lastIndexOf("\\"));
  const output = run(`$env:PATH='${taskDirectory};${windowsPathWithoutNode}'; . '${resolver}'; $script:discovery=(Get-Item Function:Invoke-ForgeNodeDiscovery).ScriptBlock; $script:voltaCalls=0; function Invoke-ForgeNodeDiscovery { param($Executable,$Arguments,$WorkingDirectory); if($Executable -match 'volta[.]exe$'){$script:voltaCalls++;throw 'Optional discovery must not run'}; & $script:discovery @PSBoundParameters }; $resolved=Resolve-ForgeNodeExecutable -RepositoryRoot '${repo}'; [pscustomobject]@{path=$resolved;voltaCalls=$script:voltaCalls}|ConvertTo-Json -Compress`);
  const value = JSON.parse(output);
  assert.equal(value.path.toLowerCase(), process.execPath.toLowerCase());
  assert.equal(value.voltaCalls, 0);
});

test("a hanging task-owned discovery process is terminated within its bound", () => {
  const output = run(`. '${resolver}'; $watch=[Diagnostics.Stopwatch]::StartNew(); $result=Invoke-ForgeNodeDiscovery -Executable '${pwsh}' -Arguments @('-NoProfile','-Command','Start-Sleep -Seconds 20') -TimeoutMilliseconds 100; [pscustomobject]@{empty=($null -eq $result);elapsedMs=$watch.ElapsedMilliseconds}|ConvertTo-Json -Compress`);
  const value = JSON.parse(output);
  assert.equal(value.empty, true);
  assert.ok(value.elapsedMs < 6000, `discovery exceeded cleanup bound: ${value.elapsedMs}`);
});

test("an unlaunchable candidate fails closed and permits the next pinned candidate", () => {
  const taskNode = process.execPath.replaceAll("'", "''");
  const output = run(`. '${resolver}'; $bad=Test-ForgeNodeCandidate -Executable '${repo}\\README.md' -ExpectedVersion '20.20.0'; $good=Test-ForgeNodeCandidate -Executable '${taskNode}' -ExpectedVersion '20.20.0'; [pscustomobject]@{bad=$bad;good=$good}|ConvertTo-Json -Compress`);
  assert.deepEqual(JSON.parse(output), {bad: false, good: true});
});
