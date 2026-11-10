# Checks src-tauri/installer/close-app.wxs on a real install.
#
# Builds two versions of a small .msi that carry the fragment the way Tauri links it (WiX 3.14,
# -ext WixUtilExtension, ICE validation on), installs the first, starts its executable and
# upgrades over it. The upgrade must end the running copy before InstallValidate, so Windows
# Installer finds no file in use: exit code 0, not 3010 (reboot required), and no files-in-use
# entry in the log. A second copy started from outside the install folder must survive.
#
# It checks the fragment, not its fit with Tauri's own main.wxs: the release build does that.
#
# Run by .github/workflows/installer.yml on windows-latest. It installs into Program Files and
# needs an elevated shell, which GitHub's Windows runners are.
$ErrorActionPreference = 'Stop'

$repo = Split-Path -Parent $PSScriptRoot
$work = Join-Path ([IO.Path]::GetTempPath()) 'msi-close-app'
New-Item -ItemType Directory -Force $work | Out-Null
Set-Location $work

# The WiX build Tauri downloads for its own .msi, verified against the hash Tauri pins.
$wixZip = Join-Path $work 'wix.zip'
Invoke-WebRequest 'https://github.com/wixtoolset/wix3/releases/download/wix3141rtm/wix314-binaries.zip' -OutFile $wixZip
$hash = (Get-FileHash $wixZip -Algorithm SHA256).Hash
if ($hash -ne '6AC824E1642D6F7277D0ED7EA09411A508F6116BA6FAE0AA5F2C7DAA2FF43D31') {
  throw "unexpected WiX download hash $hash"
}
$wix = Join-Path $work 'wix'
Expand-Archive $wixZip -DestinationPath $wix -Force

# Stand-in for codescry.exe: ping waits as long as it is told to and keeps its own file in use.
$fragment = Get-Content -Raw (Join-Path $repo 'src-tauri/installer/close-app.wxs')
foreach ($needle in @('Get-Process codescry ', "'[INSTALLDIR]codescry.exe'")) {
  if (-not $fragment.Contains($needle)) { throw "close-app.wxs no longer contains $needle" }
}
$fragment.Replace('Get-Process codescry ', 'Get-Process csdummy ').Replace("'[INSTALLDIR]codescry.exe'", "'[INSTALLDIR]csdummy.exe'") |
  Set-Content -Encoding utf8 'close-app.wxs'
Copy-Item (Join-Path $env:SystemRoot 'System32\PING.EXE') 'csdummy.exe'

function Build-Package([string]$version) {
  @"
<?xml version="1.0" encoding="utf-8"?>
<Wix xmlns="http://schemas.microsoft.com/wix/2006/wi">
  <Product Id="*" Name="MsiCloseAppCheck" Language="1033" Version="$version" Manufacturer="codescry-ci"
           UpgradeCode="6f1b2a52-8f0e-4b8e-9d55-3c2d7d6f0a11">
    <Package InstallerVersion="450" Compressed="yes" InstallScope="perMachine" Platform="x64" />
    <MajorUpgrade Schedule="afterInstallInitialize" AllowDowngrades="yes" />
    <Media Id="1" Cabinet="app.cab" EmbedCab="yes" />
    <Directory Id="TARGETDIR" Name="SourceDir">
      <Directory Id="ProgramFiles64Folder">
        <Directory Id="INSTALLDIR" Name="MsiCloseAppCheck">
          <Component Id="Main" Guid="*" Win64="yes">
            <File Id="Path" Source="csdummy.exe" KeyPath="yes" Checksum="yes" />
          </Component>
        </Directory>
      </Directory>
    </Directory>
    <Feature Id="MainProgram" Level="1"><ComponentRef Id="Main" /></Feature>
    <Feature Id="External" AllowAdvertise="no" Absent="disallow"><ComponentGroupRef Id="CloseRunningApp" /></Feature>
  </Product>
</Wix>
"@ | Set-Content -Encoding utf8 "product-$version.wxs"
  $obj = Join-Path $work "obj-$version"
  New-Item -ItemType Directory -Force $obj | Out-Null
  & (Join-Path $wix 'candle.exe') -nologo -arch x64 -ext WixUtilExtension -ext WixUIExtension -out "$obj\" 'close-app.wxs' "product-$version.wxs"
  if ($LASTEXITCODE -ne 0) { throw "candle failed for $version" }
  & (Join-Path $wix 'light.exe') -nologo -ext WixUtilExtension -ext WixUIExtension -o "app-$version.msi" `
    (Join-Path $obj 'close-app.wixobj') (Join-Path $obj "product-$version.wixobj")
  if ($LASTEXITCODE -ne 0) { throw "light failed for $version" }
}

function Install-Package([string]$version, [string]$log) {
  $msiArgs = @('/i', "`"$work\app-$version.msi`"", '/qn', '/l*v', "`"$work\$log`"")
  (Start-Process msiexec.exe -ArgumentList $msiArgs -Wait -PassThru).ExitCode
}

Build-Package '1.0.0'
Build-Package '1.0.1'

$code = Install-Package '1.0.0' 'install.log'
if ($code -ne 0) { throw "installing 1.0.0 failed with $code" }

$exe = Join-Path $env:ProgramFiles 'MsiCloseAppCheck\csdummy.exe'
$app = Start-Process $exe -ArgumentList '-n', '600', '127.0.0.1' -WindowStyle Hidden -PassThru
$other = Start-Process (Join-Path $work 'csdummy.exe') -ArgumentList '-n', '600', '127.0.0.1' -WindowStyle Hidden -PassThru
Start-Sleep -Seconds 2
if ($app.HasExited -or $other.HasExited) { throw 'the stand-in apps did not stay up' }

$code = Install-Package '1.0.1' 'upgrade.log'
$log = Get-Content -Raw (Join-Path $work 'upgrade.log')
Select-String -Path (Join-Path $work 'upgrade.log') -Pattern 'CloseRunningCodescry|Doing action: InstallValidate|RESTART MANAGER|in use' |
  ForEach-Object { $_.Line }

if ($code -ne 0) { throw "upgrading over the running app exited with $code (3010 = files were in use)" }
if (-not $app.HasExited) { throw 'the running app was not closed' }
if ($other.HasExited) { throw 'a copy outside the install folder was closed too' }
Stop-Process -Id $other.Id -Force
$close = $log.IndexOf('Doing action: CloseRunningCodescry')
$validate = $log.IndexOf('Doing action: InstallValidate')
if ($close -lt 0 -or $validate -lt 0 -or $close -gt $validate) {
  throw 'CloseRunningCodescry did not run before InstallValidate'
}
if ($log.Contains('holds file[s] in use')) { throw 'Windows Installer still found the app holding files' }
Write-Output 'ok: the upgrade closed the running app before InstallValidate'
