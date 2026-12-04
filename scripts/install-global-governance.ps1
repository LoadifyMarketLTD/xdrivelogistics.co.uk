param(
 [Parameter(Mandatory=$true)][ValidateSet('governance','super-admin','workspace-v3','fresh-pwa')][string]$Scope,
 [Parameter(Mandatory=$true)][string]$BaseRef
)
$ErrorActionPreference='Stop'
$root=Split-Path -Parent $PSScriptRoot
$base=(git -C $root rev-parse --verify "$BaseRef^{commit}")
if($LASTEXITCODE -ne 0){throw 'Invalid base commit'}
$old=git -C $root config --get core.hooksPath
if($old -and $old -ne 'scripts/governance-hooks'){throw 'Existing hooksPath detected; integrate manually instead of overriding'}
$gitHooks=git -C $root rev-parse --git-path hooks
if(-not [IO.Path]::IsPathRooted($gitHooks)){$gitHooks=Join-Path $root $gitHooks}
foreach($name in @('pre-commit','pre-push')){if(Test-Path (Join-Path $gitHooks $name)){throw "Existing $name hook detected; preserve and integrate manually"}}
& (Join-Path $PSScriptRoot 'verify-global-governance.ps1') -Root $root -Scope $Scope -BaseRef $base
git -C $root config --local xdrive.governanceScope $Scope
if($LASTEXITCODE -ne 0){throw 'Scope setup failed'}
git -C $root config --local xdrive.governanceBase $base
if($LASTEXITCODE -ne 0){throw 'Base setup failed'}
git -C $root config --local core.hooksPath scripts/governance-hooks
if($LASTEXITCODE -ne 0){throw 'Hook setup failed'}
Write-Output "LOCAL HOOKS INSTALLED scope=$Scope base=$base; local configuration is not server-side enforcement"
