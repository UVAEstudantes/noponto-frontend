[CmdletBinding()]
param([switch]$Install)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
Push-Location $root
$variantBefore = $env:APP_VARIANT
$radarEnvNames = @('EXPO_PUBLIC_RADAR_REMOTE_ENABLED','EXPO_PUBLIC_API_BASE_URL','EXPO_PUBLIC_RADAR_API_BASE_URL','EXPO_PUBLIC_GPS_HUB_URL','EXPO_PUBLIC_GPS_HUB_ROUTE')
$radarEnvBefore = @{}; foreach ($name in $radarEnvNames) { $radarEnvBefore[$name] = [Environment]::GetEnvironmentVariable($name) }
try {
    . (Join-Path $PSScriptRoot 'android-local-build-common.ps1')
    $env:APP_VARIANT = 'development'
    # Dev usa as mesmas notificacoes nativas de producao (layout e voz).
    $env:EXPO_PUBLIC_RADAR_REMOTE_ENABLED = 'true'
    $env:EXPO_PUBLIC_API_BASE_URL = 'https://noponto-api.shares.zrok.io'
    $env:EXPO_PUBLIC_RADAR_API_BASE_URL = 'https://noponto-api.shares.zrok.io'
    $env:EXPO_PUBLIC_GPS_HUB_URL = 'wss://noponto-api.shares.zrok.io/hub/gps'
    $env:EXPO_PUBLIC_GPS_HUB_ROUTE = '/hub/gps'
    $native = Get-AndroidLocalEnvironment
    if (!(Test-Path android/app/debug.keystore)) { throw 'Existing android/app/debug.keystore is required to preserve the Dev Client signing identity.' }
    Assert-FirebasePackage 'android/app/google-services.json' 'com.guilhermedesales.nononto.dev'
    if ($Install) { Get-Command adb -ErrorAction Stop | Out-Null }
    Set-AndroidLocalBuildProperties $native.Sdk $native.CMake
    Push-Location android
    try {
        & ./gradlew.bat :app:assembleDevelopmentDebug --build-cache
        if ($LASTEXITCODE) { throw 'Gradle assembleDevelopmentDebug failed.' }
    } finally { Pop-Location }
    $apk = 'android/app/build/outputs/apk/development/debug/app-development-debug.apk'
    if (!(Test-Path $apk) -or (Get-Item $apk).Length -eq 0) { throw 'Development APK was not produced.' }
    $destination = Get-LocalApkDestination 'Dev'
    Copy-Item -LiteralPath $apk -Destination $destination
    Write-Host "APK Dev: $root/$destination"
    if ($Install) {
        & adb install -r $destination
        if ($LASTEXITCODE) { throw 'ADB install failed.' }
    }
} finally {
    if ($null -eq $variantBefore) { Remove-Item Env:APP_VARIANT -ErrorAction SilentlyContinue }
    else { $env:APP_VARIANT = $variantBefore }
    foreach ($name in $radarEnvNames) {
        if ($null -eq $radarEnvBefore[$name]) { Remove-Item "Env:$name" -ErrorAction SilentlyContinue }
        else { [Environment]::SetEnvironmentVariable($name, $radarEnvBefore[$name]) }
    }
    Pop-Location
}
