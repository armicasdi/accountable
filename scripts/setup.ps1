param([switch]$StartOnly)

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
Set-Location (Join-Path $PSScriptRoot '..')
$runtimeDir = Join-Path (Get-Location) '.accountable-tools'
$nodeVersion = (Get-Content .node-version -Raw).Trim()
$architecture = switch ($env:PROCESSOR_ARCHITECTURE) {
    'ARM64' { 'arm64' }
    'AMD64' { 'x64' }
    default { throw 'The Windows installer supports x64 and arm64.' }
}
$nodeFolder = "node-v$nodeVersion-win-$architecture"
$env:Path = "$(Join-Path $runtimeDir $nodeFolder);$runtimeDir;$env:Path"

if (-not $StartOnly) {
    New-Item -ItemType Directory -Force $runtimeDir | Out-Null
    if (-not (Get-Command node.exe -ErrorAction SilentlyContinue) -or
        (& node.exe -p 'process.versions.node.split(".")[0]') -ne '24') {
        $archive = Join-Path $runtimeDir "$nodeFolder.zip"
        Invoke-WebRequest -UseBasicParsing "https://nodejs.org/dist/v$nodeVersion/$nodeFolder.zip" -OutFile $archive
        Expand-Archive -LiteralPath $archive -DestinationPath $runtimeDir -Force
        Remove-Item -LiteralPath $archive
    }
    if (-not (Get-Command uv.exe -ErrorAction SilentlyContinue)) {
        $installer = Join-Path $runtimeDir 'install-uv.ps1'
        Invoke-WebRequest -UseBasicParsing 'https://astral.sh/uv/0.10.9/install.ps1' -OutFile $installer
        $env:UV_UNMANAGED_INSTALL = $runtimeDir
        & $installer
    }
    uv.exe python install 3.12
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    if (Test-Path -LiteralPath 'uv.lock') { uv.exe sync --locked } else { uv.exe sync }
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    if (Test-Path -LiteralPath 'package-lock.json') { npm.cmd ci --no-audit --no-fund }
    else { npm.cmd install --no-audit --no-fund }
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}
npm.cmd run dev
exit $LASTEXITCODE
