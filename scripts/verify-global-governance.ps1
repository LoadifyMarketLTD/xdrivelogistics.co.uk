param(
 [string]$Root,
 [Parameter(Mandatory=$true)][ValidateSet('governance','super-admin','workspace-v3','fresh-pwa','android-flutter','hercules-all-workspaces-visual')][string]$Scope,
 [string]$BaseRef = 'HEAD',
 [string[]]$TestPaths
)
$ErrorActionPreference = 'Stop'
if([string]::IsNullOrWhiteSpace($Root)){$Root=Split-Path -Parent $PSScriptRoot}
$Root=(Resolve-Path -LiteralPath $Root).Path
$required=@('AGENTS.md','docs/governance/XDRIVE_GLOBAL_CONSTITUTION.md','docs/governance/OWNER_DECISIONS_REGISTER.md','docs/governance/GLOBAL_QUALITY_GATES.md','docs/governance/RELEASE_POLICY.md','docs/governance/projects/SUPER_ADMIN.md','docs/governance/projects/XDRIVE_HERCULES_MASTER_DIRECTIVE.md','docs/governance/projects/FRESH_PWA.md','docs/governance/projects/ANDROID_FLUTTER.md')
foreach($file in $required){if(-not(Test-Path -LiteralPath (Join-Path $Root $file))){throw "Missing authority: $file"}}
$agents=Get-Content -Raw (Join-Path $Root 'AGENTS.md')
if($agents -notmatch 'docs/governance/XDRIVE_GLOBAL_CONSTITUTION.md'){throw 'Root authority missing'}
$gates=Get-Content -Raw (Join-Path $Root 'docs/governance/GLOBAL_QUALITY_GATES.md')
1..9 | ForEach-Object {if($gates -notmatch ('G0'+$_)){throw "Missing gate G0$_"}}
if($PSBoundParameters.ContainsKey('TestPaths')){
 Write-Warning 'Fixture paths only; not valid release evidence'
 $paths=$TestPaths
}else{
 $paths=@(git -C $Root -c core.quotepath=false diff --no-renames --name-only $BaseRef --)
 if($LASTEXITCODE -ne 0){throw 'Git diff failed'}
 $paths+=@(git -C $Root -c core.quotepath=false ls-files --others --exclude-standard)
 if($LASTEXITCODE -ne 0){throw 'Git inventory failed'}
}
$paths=@($paths | Where-Object {$_} | Sort-Object -Unique)
$brand=Join-Path $Root 'public/brand'
$col=Get-Content -Raw (Join-Path $brand 'xdrive-colour-system-v1.json') | ConvertFrom-Json
$typ=Get-Content -Raw (Join-Path $brand 'xdrive-typography-v1.json') | ConvertFrom-Json
$expected=@{deepNavy='#0A234F';primaryBlue='#0B2F6B';royalBlue='#0E3FA9';actionBlue='#1D57D8';xdriveGold='#F5A300';premiumGold='#D4AF37';actionGreen='#16A34A';deepGreen='#1F7A3D';lightGreen='#4CAF50';dangerRed='#C62828';warningAmber='#F59E0B';trackingTeal='#0D9488';pureWhite='#FFFFFF';lightCanvas='#F4F6F8';softGrey='#E5E7EB';charcoal='#1A1F2B';primaryText='#1F2937';secondaryText='#4B5563'}
if(@($col.colors.PSObject.Properties).Count -ne 18 -or $col.theme -ne 'light'){throw 'Canonical colour authority changed'}
$css=Get-Content -Raw (Join-Path $brand 'xdrive-colour-system-v1.css')
foreach($key in $expected.Keys){
 if($col.colors.$key -ne $expected[$key]){throw "Colour mismatch: $key"}
 $name=([regex]::Replace($key,'[A-Z]',{param($m) '-'+$m.Value.ToLowerInvariant()}))
 if($css -notmatch ('--xd-color-'+$name+':\s*'+$expected[$key]+';')){throw "CSS colour mismatch: $key"}
}
if($typ.typography.family -ne 'Inter' -or @($typ.typography.tokens.PSObject.Properties).Count -ne 17 -or ($typ.typography.weights -join ',') -ne '400,500,600,700' -or ($typ.spacing -join ',') -ne '4,8,12,16,20,24,32,40,48'){throw 'Typography or spacing authority mismatch'}
$pairs=@{primary='royalBlue,pureWhite';commercial='xdriveGold,deepNavy';positive='deepGreen,pureWhite';danger='dangerRed,pureWhite';secondary='pureWhite,deepNavy'}
if(@($typ.components.actionPairs.PSObject.Properties).Count -ne 5){throw 'Action authority count mismatch'}
foreach($key in $pairs.Keys){if(($typ.components.actionPairs.$key -join ',') -ne $pairs[$key]){throw "Action authority mismatch: $key"}}
if(($col.buttonPairs.quoteNow -join ',') -ne $pairs.commercial -or ($col.buttonPairs.submitQuote -join ',') -ne $pairs.commercial -or ($col.buttonPairs.viewMap -join ',') -ne $pairs.primary){throw 'Commercial/map action authority mismatch'}
Write-Output 'CANONICAL DESIGN AUTHORITY PASS: 18 colours, 17 typography tokens, 9 spacing tokens, 5 action pairs; runtime UI not validated'

# Direct scope ownership; shared files require explicit recorded approval and exact paths.
# Never inherit another worktree's scope or exception declarations.
$sharedPaths=@()
$approval=$null
if((git -C $Root config --bool --get extensions.worktreeConfig) -eq 'true'){
 $sharedPaths=@(git -C $Root config --worktree --get-all xdrive.governanceSharedPath 2>$null)
 $approval=git -C $Root config --worktree --get xdrive.governanceApproval 2>$null
}
$testOwners=Get-Content -Raw (Join-Path $Root 'docs/governance/PROJECT_TEST_OWNERSHIP.json') | ConvertFrom-Json
$ownedTests=@{}
foreach($entry in $testOwners.PSObject.Properties){
 if($entry.Name -notin @('super-admin','workspace-v3','fresh-pwa')){throw "Invalid test owner: $($entry.Name)"}
 foreach($file in $entry.Value){
  if($file -cnotmatch '^(?:__tests__/[A-Za-z0-9_.-]+\.test\.tsx?|e2e/[A-Za-z0-9_.-]+\.spec\.tsx?)$'){throw "Invalid registered test path: $file"}
  if($ownedTests.ContainsKey($file)){throw "Duplicate test ownership: $file"}
  $ownedTests[$file]=$entry.Name
 }
}
$direct=@{
 'super-admin'='^app/(api/)?super-admin/'
 'workspace-v3'='^app/(admin|broker|company|courier-workspace|customer|driver|exchange|finance|operations-diary|components/workspace)/'
 'fresh-pwa'='^app/driver-pwa-fresh/'
}
foreach($raw in $paths){
 $p=$raw.Replace('\','/')
 if($p -match '^\.github/workflows/'){throw "GitHub Actions prohibited: $p"}
 if($Scope -eq 'hercules-all-workspaces-visual'){
  # Owner 2027-01-01: all authenticated workspace visuals; API, database, native/PWA and public assets remain protected.
  if($p -cmatch '/(?:route|actions?)\.tsx?$'){throw "Server route/action modification outside visual scope: $p"}
  $visualRoute=$p -cmatch '^app/(admin|broker|customer|driver|super-admin|corporate-customer|components/workspace|visual-fixture)/'
  $testPath=$p -cmatch '^(?:__tests__/[A-Za-z0-9_.-]+\.test\.tsx?|e2e/[A-Za-z0-9_.-]+\.spec\.tsx?|e2e/helpers/workspaceRecoveryFixtures\.ts)$'
  $scopeDocuments=@('AGENTS.md','docs/governance/OWNER_DECISIONS_REGISTER.md','docs/governance/RELEASE_POLICY.md','docs/governance/XDRIVE_GLOBAL_CONSTITUTION.md','docs/governance/projects/SUPER_ADMIN.md','docs/governance/projects/XDRIVE_HERCULES_MASTER_DIRECTIVE.md','scripts/verify-global-governance.ps1','scripts/install-global-governance.ps1')
  $fontFiles=@('InstrumentSans-variable.ttf','InstrumentSans-OFL.txt','InstrumentSans-METADATA.pb','JetBrainsMono-variable.ttf','JetBrainsMono-OFL.txt','JetBrainsMono-METADATA.pb','SOURCE.json') | ForEach-Object {'public/brand/hercules-4179/fonts/'+$_}
  $encoding=@{'app/components/AuthRedirectGuard.tsx'=@('936c8147424a9e53fbfbadd2c03645077467e692','e2b8855bae9b6b4254d4fc9207aa7434e4be8951');'app/login/page.tsx'=@('d7239b7f06941270a2b3786396a6d5371e90e906','02a649bac5ab9e89f5b4cd42932ee747b788e90e')}
  if($encoding.ContainsKey($p)){
   if($PSBoundParameters.ContainsKey('TestPaths')){throw "Exact encoding path requires real diff: $p"}
   $before=git -C $Root rev-parse "${BaseRef}:$p"
   $after=git -C $Root hash-object --path=$p (Join-Path $Root $p)
   if($LASTEXITCODE -ne 0 -or $before -cne $encoding[$p][0] -or $after -cne $encoding[$p][1]){throw "Unauthorized encoding path modification: $p"}
   continue
  }
  # 2027-01-01 16:40/16:44 owner expressly authorizes removing global legacy cascade.
  # Exact transformation only: legacy public styles/declarations must remain intact.
  if($p -ceq 'app/globals.css'){
   if($PSBoundParameters.ContainsKey('TestPaths')){throw 'Global cascade change requires real source diff'}
   & node (Join-Path $Root 'scripts/verify-hercules-legacy-cascade.cjs') $Root $BaseRef
   if($LASTEXITCODE -ne 0){throw 'Legacy cascade isolation verification failed'}
   continue
  }
  if($p -ceq 'scripts/verify-hercules-legacy-cascade.cjs'){continue}
  # 2027-01-01 16:57: exact Hercules documentation transfer and retirement of named historical visual mandates.
  $retiredVisualMandates=@('docs/architecture/shared-ui-phase-2-inventory.md','docs/audit/XDRIVE_WORKSPACE_ROLE_COMPLETION_REAUDIT_2026-10-10.md','docs/benchmarks/XDRIVE_DASHBOARD_ROLE_MASTER_BLUEPRINT_2026-09-26.md','docs/benchmarks/XDRIVE_OPERATIONAL_WORKSPACE_SHELL_CANONICAL_2026-09-28.md','docs/blueprints/SUPER_ADMIN_CARGOMAX_ENTERPRISE_TRANSFORMATION_BLUEPRINT_2026-09-07.md','docs/blueprints/SUPER_ADMIN_CARGOMAX_SHIPNOW_ENTERPRISE_EXECUTION_BLUEPRINT_2026-09-07.md','docs/checkpoints/XDRIVE_7_WORKSPACES_LQD_AUDIT_2026-10-17.md','docs/checkpoints/XDRIVE_ADMIN_MARKETPLACE_GLOBAL_IDENTITY_2026-10-17.md','docs/checkpoints/XDRIVE_DIARY_READABILITY_2026-10-18.md','docs/checkpoints/XDRIVE_GLOBAL_READABLE_TYPE_2026-10-18.md','docs/checkpoints/XDRIVE_HANDOFF_2026-10-11.md','docs/checkpoints/XDRIVE_LEGAL_CONTRACTUAL_GATE_CHECKPOINT_2026-09-04_2215.md','docs/checkpoints/XDRIVE_MASTER_HANDOFF_2026-09-28.md','docs/checkpoints/XDRIVE_OWNER_DRIVER_MORE_CONTINUATION_HANDOFF_2026-10-03.md','docs/checkpoints/XDRIVE_OWNER_DRIVER_P0_FULL_AUDIT_2026-10-03.md','docs/super-admin/SA-V1-CHECKPOINT-20261201.md','docs/super-admin/MASTER_CONTRACT_FINAL.md','docs/ui/cx/super-admin-dashboard.md','docs/architecture/shared-ui-phase-2.md','docs/architecture/workspace-foundation.md','docs/checkpoints/XDRIVE_MORE_ALL_WORKSPACES_AUDIT_2026-10-03.md')
  if($retiredVisualMandates -ccontains $p){if(Test-Path (Join-Path $Root $p)){throw "Retired visual mandate must be physically absent: $p"};continue}
  $authenticDocumentation=@('docs/hercules-4179/original/README.md','docs/hercules-4179/original/audit/XDRIVE_HERCULES_COMPLETE_COMPATIBILITY_AUDIT_V1.md','docs/hercules-4179/original/integration.md','docs/hercules-4179/original/limitations.md','docs/hercules-4179/original/r2-registers.md','docs/hercules-4179/original/registers.md','docs/hercules-4179/original/samples.md','docs/hercules-4179/original/validation.md','docs/hercules-4179/.gitattributes','docs/hercules-4179/README.md','docs/hercules-4179/source-manifest.csv','docs/hercules-4179/provenance.json','docs/super-admin/FUNCTIONAL_SECURITY_CONTRACT.md','docs/design-system/XDRIVE_OFFICIAL_DESIGN_SYSTEM_V1.md','docs/design-system/XDRIVE_OFFICIAL_COLOUR_SYSTEM_V1.md','scripts/verify-hercules-original-documents.cjs')
  if($authenticDocumentation -ccontains $p){if($PSBoundParameters.ContainsKey('TestPaths')){throw 'Original document verification requires actual files'}; & node (Join-Path $Root 'scripts/verify-hercules-original-documents.cjs') $Root $BaseRef; if($LASTEXITCODE -ne 0){throw 'Original document verification failed'};continue}
  if(-not ($visualRoute -or $testPath -or $scopeDocuments -ccontains $p -or $fontFiles -ccontains $p)){throw "Outside owner-authorized Hercules visual scope: $p"}
  continue
 }
 if($Scope -eq 'governance'){
  # Owner-authorized Hercules cleanup: exact historical documentation deletions only.
  if($p -cmatch '^docs/(benchmarks/(CX_|XDRIVE_CARRIER_VISUAL_CONSISTENCY_IMPLEMENTATION_BLUEPRINT_|XDRIVE_CX_)|blueprints/XDRIVE_CX_|checkpoints/XDRIVE_CX_|design/(CX_TO_XDRIVE_|XDRIVE_WORKSPACE_CONSTRUCTION_MASTER_PLAN_v3)|reference/courier-exchange/|ui/cx/)' -and $p -notmatch 'super.admin|corporate|fresh.pwa|reserve|flutter'){
   $change=@(git -C $Root -c core.quotepath=false diff --no-renames --name-status $BaseRef -- $p)
   if($LASTEXITCODE -eq 0 -and $change.Count -eq 1 -and $change[0] -ceq ("D`t"+$p) -and -not(Test-Path -LiteralPath (Join-Path $Root $p))){continue}
  }
  if($p -notmatch '^(AGENTS\.md$|docs/governance/|scripts/(verify|test|install)-global-governance\.ps1$|scripts/governance-hooks/|scripts/(hercules-execution-gate|netlify-release-gate)\.mjs$)'){throw "Outside governance scope: $p"}
  continue
 }
 if($p -match '^(AGENTS\.md$|docs/governance/|scripts/(verify|test|install)-global-governance\.ps1$|scripts/governance-hooks/|scripts/(hercules-execution-gate|netlify-release-gate)\.mjs$)'){throw "Governance modification outside scope: $p"}
 if($Scope -ne 'super-admin' -and $p -match '^app/(api/)?super-admin(/|$)'){throw "Super Admin protected: $p"}
 if($Scope -ne 'fresh-pwa' -and $p -match '^app/driver-pwa-fresh(/|$)'){throw "Fresh PWA protected: $p"}
 if($p -match '^driver-pwa-reserve(/|$)'){throw "Reserve PWA protected: $p"}
 if($Scope -eq 'super-admin' -and $p -match '^app/(admin|broker|company|courier-workspace|customer|driver|exchange|m|operations-diary)(/|$)'){throw "Operational workspace protected: $p"}
 if($Scope -eq 'fresh-pwa' -and $p -match '^app/(admin|broker|company|courier-workspace|customer|driver|exchange|m|operations-diary)(/|$)'){throw "Operational workspace protected: $p"}
 if($p -match '^(docs/design-system/|public/brand/xdrive-(colour-system|typography)-v1\.|scripts/check-xdrive-design-authority\.cjs$)'){throw "Canonical design authority protected: $p"}
 if($p -match '^(supabase/migrations|database)(/|$)'){throw "Database change requires separate scope and authorization: $p"}
 if($Scope -eq 'android-flutter'){throw 'Native Flutter requires its own checkout and mirror validation; this web gate cannot certify it'}
 if($ownedTests.ContainsKey($p)){
  if($ownedTests[$p] -ne $Scope){throw "Test belongs to another project: $p ($($ownedTests[$p]))"}
  continue
 }
 if($p -notmatch $direct[$Scope]){
  if(-not $approval -or $sharedPaths -cnotcontains $p){throw "Shared or unclassified path requires exact approved scope declaration: $p"}
  Write-Warning "Shared path declaration: $p; approval reference=$approval; independent verification still required"
 }
}
if(-not $PSBoundParameters.ContainsKey('TestPaths')){
 & node (Join-Path $Root 'docs/governance/verify-design-diff.cjs') $Root $BaseRef
 if($LASTEXITCODE -ne 0){throw 'Design diff literal check failed'}
}
Write-Output "GOVERNANCE STRUCTURE AND PATH CHECK PASS; scope=$Scope; paths=$($paths.Count); NOT a release certificate"
