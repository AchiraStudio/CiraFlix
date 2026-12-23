<#
.SYNOPSIS
  One-time Android toolchain setup for CiraFlix (about 5 GB of downloads).

.DESCRIPTION
  Installs JDK 17, the Android command-line tools, SDK platform, build tools and
  NDK, sets JAVA_HOME / ANDROID_HOME / NDK_HOME for your user account, then
  generates the Android project.

  Run it yourself in an interactive terminal: Google's SDK licenses are shown and
  you decide whether to accept them.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\setup-android.ps1
#>
param(
  # Where the SDK goes. Defaults to the drive holding this project.
  [string]$SdkRoot = (Join-Path (Split-Path -Qualifier $PSScriptRoot) '\Android\Sdk'),
  [string]$Platform = 'android-36'
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$project = Split-Path $PSScriptRoot -Parent
$repository = 'https://dl.google.com/android/repository/'

function Assert-LastExit([string]$what) {
  if ($LASTEXITCODE -ne 0) { throw "$what failed with exit code $LASTEXITCODE" }
}

# Tauri links the native library into the Android project with symlinks.
$unlock = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\AppModelUnlock'
$devMode = (Get-ItemProperty $unlock -ErrorAction SilentlyContinue).AllowDevelopmentWithoutDevLicense
if ($devMode -ne 1) {
  throw 'Turn on Windows Developer Mode first (Settings > System > For developers), then run this again.'
}

# --- JDK ---------------------------------------------------------------------
function Find-Jdk {
  if ($env:JAVA_HOME -and (Test-Path "$env:JAVA_HOME\bin\javac.exe")) { return $env:JAVA_HOME }
  Get-ChildItem 'C:\Program Files\Microsoft\jdk-17*', 'C:\Program Files\Eclipse Adoptium\jdk-17*' -ErrorAction SilentlyContinue |
    Where-Object { Test-Path "$($_.FullName)\bin\javac.exe" } |
    Select-Object -Last 1 -ExpandProperty FullName
}

$jdk = Find-Jdk
if (-not $jdk) {
  winget install --id Microsoft.OpenJDK.17 --exact
  Assert-LastExit 'JDK install'
  $jdk = Find-Jdk
  if (-not $jdk) { throw 'JDK 17 was installed but not found. Set JAVA_HOME and run this again.' }
}
$env:JAVA_HOME = $jdk
Write-Host "JDK: $jdk"

# --- Command-line tools ------------------------------------------------------
$sdkmanager = Join-Path $SdkRoot 'cmdline-tools\latest\bin\sdkmanager.bat'
if (-not (Test-Path $sdkmanager)) {
  [xml]$index = (Invoke-WebRequest "${repository}repository2-3.xml" -UseBasicParsing).Content
  $package = $index.DocumentElement.remotePackage | Where-Object { $_.path -eq 'cmdline-tools;latest' }
  $archive = $package.archives.archive | Where-Object { $_.'host-os' -eq 'windows' }
  if (-not $archive) { throw 'Could not find the Windows command-line tools in the Android repository index.' }

  Write-Host 'Android SDK terms: https://developer.android.com/studio/terms'
  if ((Read-Host 'Download the Android command-line tools under those terms? (y/N)') -ne 'y') {
    throw 'Cancelled.'
  }

  $work = Join-Path ([IO.Path]::GetTempPath()) "ciraflix-android-$([Guid]::NewGuid())"
  New-Item -ItemType Directory -Path $work | Out-Null
  $zip = Join-Path $work 'cmdline-tools.zip'
  Invoke-WebRequest "$repository$($archive.complete.url)" -OutFile $zip -UseBasicParsing

  $algorithm = $archive.complete.checksum.type.ToUpper()
  $actual = (Get-FileHash $zip -Algorithm $algorithm).Hash
  if ($actual -ne $archive.complete.checksum.'#text') { throw "Checksum mismatch for $zip" }

  Expand-Archive $zip -DestinationPath $work
  New-Item -ItemType Directory -Force -Path (Join-Path $SdkRoot 'cmdline-tools') | Out-Null
  Move-Item (Join-Path $work 'cmdline-tools') (Join-Path $SdkRoot 'cmdline-tools\latest')
  Write-Host "Command-line tools installed. The download is still in $work and can be deleted."
}

# --- SDK packages ------------------------------------------------------------
Write-Host 'Review and accept the SDK licenses:'
& $sdkmanager --sdk_root=$SdkRoot --licenses
Assert-LastExit 'License step'

# --channel=0 lists stable releases only.
$available = & $sdkmanager --sdk_root=$SdkRoot --list --channel=0
Assert-LastExit 'Listing SDK packages'

function Get-Newest([string]$prefix) {
  $available |
    ForEach-Object { if ($_ -match "^\s*$prefix;([\d.]+)\s") { $Matches[1] } } |
    Sort-Object { [version]$_ } |
    Select-Object -Last 1
}

$ndk = Get-Newest 'ndk'
$buildTools = Get-Newest 'build-tools'
if (-not $ndk -or -not $buildTools) { throw 'Could not read NDK / build-tools versions from sdkmanager.' }

& $sdkmanager --sdk_root=$SdkRoot 'platform-tools' "platforms;$Platform" "build-tools;$buildTools" "ndk;$ndk"
Assert-LastExit 'SDK package install'

# --- Environment -------------------------------------------------------------
$variables = @{
  JAVA_HOME    = $jdk
  ANDROID_HOME = $SdkRoot
  NDK_HOME     = Join-Path $SdkRoot "ndk\$ndk"
}
foreach ($name in $variables.Keys) {
  [Environment]::SetEnvironmentVariable($name, $variables[$name], 'User')
  Set-Item "Env:$name" $variables[$name]
  Write-Host "$name = $($variables[$name])"
}

# --- Android project ---------------------------------------------------------
rustup target add aarch64-linux-android armv7-linux-androideabi i686-linux-android x86_64-linux-android
Assert-LastExit 'Rust target install'

Push-Location $project
try {
  if (-not (Test-Path 'src-tauri\gen\android')) {
    npx tauri android init
    Assert-LastExit 'tauri android init'
  }
} finally {
  Pop-Location
}

Write-Host ''
Write-Host 'Done. Open a new terminal, then:'
Write-Host '  npm run tauri android dev                      (phone with USB debugging, or an emulator)'
Write-Host '  npm run tauri android build -- --apk --debug   (installable test APK)'
