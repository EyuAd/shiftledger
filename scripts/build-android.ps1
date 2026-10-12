param(
    [string]$Architectures = 'arm64-v8a,x86_64',
    [string]$AndroidSdk = "$env:LOCALAPPDATA\Android\Sdk",
    [string]$JavaDirectory = $env:JAVA_HOME,
    [string]$InputApk,
    [switch]$Incremental
)
$ErrorActionPreference = 'Stop'
$projectDirectory = Split-Path -Parent $PSScriptRoot
$signingDirectory = Join-Path $projectDirectory '.signing'
$releaseDirectory = Join-Path $projectDirectory 'releases'
$bundledNode = Join-Path $env:USERPROFILE '.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe'
$nodeExecutable = if (Test-Path -LiteralPath $bundledNode) { $bundledNode } else { (Get-Command node -ErrorAction Stop).Source }
if (-not (Test-Path -LiteralPath $AndroidSdk)) { throw 'Install the Android SDK, or pass -AndroidSdk with its location.' }
if (-not (Test-Path -LiteralPath (Join-Path $JavaDirectory 'bin\java.exe'))) { throw 'Set JAVA_HOME or pass -JavaDirectory with a JDK 17 or newer.' }
$environmentNames = @('PATH', 'JAVA_HOME', 'ANDROID_HOME', 'ANDROID_SDK_ROOT', 'CI', 'NODE_ENV', 'SHIFTLEDGER_KEYSTORE_PATH', 'SHIFTLEDGER_KEYSTORE_PASSWORD')
$savedEnvironment = @{}
foreach ($name in $environmentNames) { $savedEnvironment[$name] = [Environment]::GetEnvironmentVariable($name, 'Process') }
Push-Location $projectDirectory
try {
    $env:PATH = (Split-Path -Parent $nodeExecutable) + ';' + (Join-Path $JavaDirectory 'bin') + ';' + $env:PATH
    $env:JAVA_HOME = $JavaDirectory
    $env:ANDROID_HOME = $AndroidSdk
    $env:ANDROID_SDK_ROOT = $AndroidSdk
    $env:CI = '1'
    $env:NODE_ENV = 'production'
    New-Item -ItemType Directory -Force -Path $signingDirectory, $releaseDirectory | Out-Null
    $keystorePath = Join-Path $signingDirectory 'shiftledger-release.jks'
    $passwordPath = Join-Path $signingDirectory 'keystore-password.txt'
    if ((Test-Path -LiteralPath $keystorePath) -and -not (Test-Path -LiteralPath $passwordPath)) {
        throw 'The signing key exists but its password file is missing. Restore the original password; do not replace the key.'
    }
    if (-not (Test-Path -LiteralPath $passwordPath)) {
        $randomBytes = New-Object byte[] 32
        $randomGenerator = [Security.Cryptography.RandomNumberGenerator]::Create()
        try { $randomGenerator.GetBytes($randomBytes) } finally { $randomGenerator.Dispose() }
        [IO.File]::WriteAllText($passwordPath, [Convert]::ToBase64String($randomBytes))
    }
    $env:SHIFTLEDGER_KEYSTORE_PASSWORD = [IO.File]::ReadAllText($passwordPath).Trim()
    $env:SHIFTLEDGER_KEYSTORE_PATH = $keystorePath
    if (-not (Test-Path -LiteralPath $keystorePath)) {
        & (Join-Path $JavaDirectory 'bin\keytool.exe') -genkeypair -noprompt -keystore $keystorePath -storetype PKCS12 -alias shiftledger -keyalg RSA -keysize 3072 -validity 10000 -dname 'CN=ShiftLedger, OU=Mobile, O=ShiftLedger' -storepass:env SHIFTLEDGER_KEYSTORE_PASSWORD -keypass:env SHIFTLEDGER_KEYSTORE_PASSWORD
        if ($LASTEXITCODE -ne 0) { throw 'Could not generate the Android signing key.' }
    }
    if (-not $InputApk) {
        $prebuildArguments = @('node_modules/expo/bin/cli', 'prebuild', '--platform', 'android', '--no-install')
        if ($Incremental) { $prebuildArguments += '--no-clean' }
        & $nodeExecutable @prebuildArguments
        if ($LASTEXITCODE -ne 0) { throw 'Native project generation failed.' }
        Push-Location (Join-Path $projectDirectory 'android')
        try {
            & .\gradlew.bat app:assembleRelease "-PreactNativeArchitectures=$Architectures" --no-daemon --max-workers=2 --console=plain
            if ($LASTEXITCODE -ne 0) { throw 'Android release build failed.' }
        } finally { Pop-Location }
        $InputApk = Join-Path $projectDirectory 'android\app\build\outputs\apk\release\app-release.apk'
    }
    $InputApk = (Resolve-Path -LiteralPath $InputApk).Path
    $version = (Get-Content -Raw app.json | ConvertFrom-Json).expo.version
    $apkPath = Join-Path $releaseDirectory "ShiftLedger-$version-android.apk"
    $buildTools = Get-ChildItem -LiteralPath (Join-Path $AndroidSdk 'build-tools') -Directory | Where-Object { Test-Path -LiteralPath (Join-Path $_.FullName 'apksigner.bat') } | Sort-Object { [version]$_.Name } -Descending | Select-Object -First 1
    if (-not $buildTools) { throw 'Install Android build-tools to sign and verify the APK.' }
    $alignedApk = Join-Path $releaseDirectory 'aligned.apk'
    & (Join-Path $buildTools.FullName 'zipalign.exe') -P 16 -f 4 $InputApk $alignedApk
    if ($LASTEXITCODE -ne 0) { throw 'APK alignment failed.' }
    & (Join-Path $buildTools.FullName 'apksigner.bat') sign --ks $keystorePath --ks-key-alias shiftledger --ks-pass env:SHIFTLEDGER_KEYSTORE_PASSWORD --key-pass env:SHIFTLEDGER_KEYSTORE_PASSWORD --out $apkPath $alignedApk
    if ($LASTEXITCODE -ne 0) { throw 'APK signing failed.' }
    & (Join-Path $buildTools.FullName 'apksigner.bat') verify --verbose --print-certs $apkPath
    if ($LASTEXITCODE -ne 0) { throw 'APK signature verification failed.' }
    $hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $apkPath).Hash.ToLowerInvariant()
    [IO.File]::WriteAllText("$apkPath.sha256", "$hash  $([IO.Path]::GetFileName($apkPath))`n")
    Write-Output "APK ready: $apkPath"
    Write-Output 'Keep .signing backed up privately. Future app updates require this same key.'
} finally {
    Pop-Location
    foreach ($name in $environmentNames) { [Environment]::SetEnvironmentVariable($name, $savedEnvironment[$name], 'Process') }
}
