# One explicit AGY launch in a previously prepared disposable workspace.
[CmdletBinding()]
param(
  [Parameter(Mandatory=$true)][string]$Package,
  [Parameter(Mandatory=$true)][string]$Prompt,
  [Parameter(Mandatory=$true)][string]$Proxy
)
$ErrorActionPreference = 'Stop'
foreach ($roArgument in @($Package,$Prompt,$Proxy)) {
  if (-not [IO.Path]::IsPathFullyQualified($roArgument)) { throw 'All input paths must be absolute.' }
  if (-not (Test-Path -LiteralPath $roArgument -PathType Leaf)) { throw 'Required input missing.' }
}
$roPackage = Get-Content -LiteralPath $Package -Raw | ConvertFrom-Json
if ($roPackage.schema -cne 'rop-agy-readonly-package-v1') { throw 'Unknown package schema.' }
$roBase = [IO.Path]::GetFullPath($roPackage.base)
$roWorkspace = [IO.Path]::GetFullPath($roPackage.workspace)
if ($roWorkspace -cne (Join-Path $roBase 'workspace')) { throw 'Unexpected workspace.' }
if ([IO.Path]::GetFullPath($Prompt).StartsWith($roWorkspace+'\',[StringComparison]::OrdinalIgnoreCase)) { throw 'Prompt must be outside delegated workspace.' }
foreach ($roItem in @(@{path=$roPackage.guard;sha=$roPackage.guard_sha256},@{path=$roPackage.policy;sha=$roPackage.policy_sha256},@{path=$roPackage.hook;sha=$roPackage.hook_sha256})) {
  if ((Get-FileHash -LiteralPath $roItem.path -Algorithm SHA256).Hash.ToLowerInvariant() -cne $roItem.sha) { throw 'Guard, hook, or policy drift.' }
}
foreach ($roInput in $roPackage.sources) {
  if ((Get-FileHash -LiteralPath $roInput.path -Algorithm SHA256).Hash.ToLowerInvariant() -cne $roInput.sha256) { throw 'Input copy drift.' }
  if ((Get-Item -LiteralPath $roInput.path).Length -ne $roInput.bytes) { throw 'Input copy size drift.' }
}
$roReserved = Join-Path $roBase 'launch-reserved.json'
$roLaunched = Join-Path $roBase 'launch.json'
$roOutput = Join-Path $roBase 'supervisor'
foreach ($roPath in @($roReserved,$roLaunched,$roOutput)) { if (Test-Path -LiteralPath $roPath) { throw 'Single launch already reserved; never auto-retry.' } }
$roAgy = (Get-Command agy -ErrorAction Stop).Source
$roVersion = (& $roAgy --version).Trim()
if ($LASTEXITCODE -ne 0) { throw 'AGY version probe failed.' }
$roSession = [guid]::NewGuid().ToString()
$roPromptSha = (Get-FileHash -LiteralPath $Prompt -Algorithm SHA256).Hash.ToLowerInvariant()
function Write-RoNewJson([string]$Path,[object]$Value) {
  $roBytes = [Text.Encoding]::UTF8.GetBytes(($Value | ConvertTo-Json -Depth 12)+"`n")
  $roStream = [IO.File]::Open($Path,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::Read)
  try { $roStream.Write($roBytes,0,$roBytes.Length);$roStream.Flush($true) } finally { $roStream.Dispose() }
}
$roInfo = [Diagnostics.ProcessStartInfo]::new()
$roInfo.FileName = $roPackage.python
$roInfo.UseShellExecute = $false
$roInfo.CreateNoWindow = $true
$roInfo.WindowStyle = [Diagnostics.ProcessWindowStyle]::Hidden
$roInfo.WorkingDirectory = $roWorkspace
foreach ($roArg in @('-B',$Proxy,'run','--session-id',$roSession,'--workspace',$roWorkspace,'--output-dir',$roOutput,
  '--stdin-file',$Prompt,'--stall-seconds','120','--poll-seconds','0.5','--',$roAgy,'--input-format','stream-json','--output-format','stream-json')) { [void]$roInfo.ArgumentList.Add($roArg) }
Write-RoNewJson $roReserved @{session_id=$roSession;output_dir=$roOutput;prompt_sha256=$roPromptSha;automatic_retry=$false}
$roProcess = [Diagnostics.Process]::Start($roInfo)
if ($null -eq $roProcess) { throw 'Launch failed; preserve reservation.' }
$roRecord = [ordered]@{session_id=$roSession;package=[IO.Path]::GetFullPath($Package);workspace=$roWorkspace;output_dir=$roOutput;
  prompt=[IO.Path]::GetFullPath($Prompt);prompt_sha256=$roPromptSha;provider='agy';version=$roVersion;
  supervisor_pid=$roProcess.Id;supervisor_creation_filetime_100ns=$roProcess.StartTime.ToFileTime();
  model=$null;effort=$null;permission_override_flags=@();hard_timeout=$null;automatic_retry=$false;
  protection='Tool hook only; not an OS sandbox';root_audit_required=$true}
Write-RoNewJson $roLaunched $roRecord
$roRecord | ConvertTo-Json -Depth 12 -Compress
