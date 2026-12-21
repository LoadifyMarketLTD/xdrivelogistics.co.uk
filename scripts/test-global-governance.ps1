$ErrorActionPreference='Stop'
$gate=Join-Path $PSScriptRoot 'verify-global-governance.ps1'
$cases=@(
 @{Scope='super-admin';Paths=@('__tests__/commandCentreMetrics.test.ts','__tests__/onboardingRecoveryWorkflow.test.ts','__tests__/superAdminNavigationPerformance.test.ts','__tests__/superAdminRecoveryPresentation.test.tsx');Pass=$true},
 @{Scope='workspace-v3';Paths=@('__tests__/commandCentreMetrics.test.ts');Pass=$false},
 @{Scope='workspace-v3';Paths=@('__tests__/driverCancellationRequestContract.test.ts','__tests__/herculesCompanyOperationalReplacement.test.tsx','__tests__/herculesOperationalRouteContinuation.test.tsx','__tests__/herculesOriginalMyLoadsRoutes.test.tsx','e2e/hercules-live-map.spec.ts');Pass=$true},
 @{Scope='super-admin';Paths=@('e2e/hercules-live-map.spec.ts');Pass=$false},
 @{Scope='workspace-v3';Paths=@('e2e/unregistered-hercules.spec.ts');Pass=$false},
 @{Scope='fresh-pwa';Paths=@('__tests__/superAdminRecoveryPresentation.test.tsx');Pass=$false},
 @{Scope='super-admin';Paths=@('__tests__/superAdminUnregistered.test.ts');Pass=$false},
 @{Scope='super-admin';Paths=@('__tests__/authSessionMembershipRole.test.ts');Pass=$false},
 @{Scope='super-admin';Paths=@('docs/governance/PROJECT_TEST_OWNERSHIP.json');Pass=$false},
 @{Scope='governance';Paths=@('AGENTS.md','docs/governance/projects/FRESH_PWA.md');Pass=$true},
 @{Scope='governance';Paths=@('app/page.tsx');Pass=$false},
 @{Scope='governance';Paths=@('scripts/hercules-execution-gate.mjs','scripts/netlify-release-gate.mjs','docs/governance/hercules-execution-evidence.json');Pass=$true},
 @{Scope='workspace-v3';Paths=@('scripts/hercules-execution-gate.mjs');Pass=$false},
 @{Scope='workspace-v3';Paths=@('app/super-admin/page.tsx');Pass=$false},
 @{Scope='fresh-pwa';Paths=@('app/api/super-admin/route.ts');Pass=$false},
 @{Scope='android-flutter';Paths=@('.github/workflows/test.yml');Pass=$false},
 @{Scope='super-admin';Paths=@('docs/governance/XDRIVE_GLOBAL_CONSTITUTION.md');Pass=$false},
 @{Scope='workspace-v3';Paths=@('app/driver-pwa-fresh/page.tsx');Pass=$false},
 @{Scope='super-admin';Paths=@('app/driver/page.tsx');Pass=$false},
 @{Scope='fresh-pwa';Paths=@('driver-pwa-reserve/src/App.tsx');Pass=$false},
 @{Scope='fresh-pwa';Paths=@('supabase/migrations/test.sql');Pass=$false},
 @{Scope='fresh-pwa';Paths=@('app/driver-pwa-fresh/page.tsx');Pass=$true},
 @{Scope='workspace-v3';Paths=@('app/driver/page.tsx');Pass=$true},
 @{Scope='super-admin';Paths=@('app/globals.css');Pass=$false},
 @{Scope='fresh-pwa';Paths=@('lib/auth.ts');Pass=$false},
 @{Scope='workspace-v3';Paths=@('public/brand/xdrive-colour-system-v1.json');Pass=$false},
 @{Scope='android-flutter';Paths=@('app/driver/page.tsx');Pass=$false}
)
foreach($c in $cases){$passed=$true;try{& $gate -Scope $c.Scope -TestPaths $c.Paths -WarningAction SilentlyContinue | Out-Null}catch{$passed=$false};if($passed -ne $c.Pass){throw "Unexpected result: $($c.Scope) $($c.Paths)"};Write-Output "PASS $($c.Scope) $($c.Paths) expected=$($c.Pass)"}
Write-Output "$($cases.Count)/$($cases.Count) fixture tests PASS"
