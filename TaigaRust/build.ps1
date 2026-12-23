param([switch]$TestUI)
$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
$oldPath = $env:PATH
$oldCargo = $env:CARGO_HOME
$oldRust = $env:RUSTUP_HOME
$oldFlags = $env:CARGO_ENCODED_RUSTFLAGS
try {
    $tools = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\RustTools'))
    if (Test-Path "$tools\cargo\bin\cargo.exe") {
        $env:RUSTUP_HOME = "$tools\rustup"
        $env:CARGO_HOME = "$tools\cargo"
        $toolchain = "$env:RUSTUP_HOME\toolchains\stable-x86_64-pc-windows-gnu"
        $env:PATH = "$tools\mingw64\bin;$toolchain\lib\rustlib\x86_64-pc-windows-gnu\bin\self-contained;$env:CARGO_HOME\bin;$oldPath"
    }
    # Keep local paths out of panic locations, including dependency sources.
    # Cargo's encoded form preserves paths containing spaces.
    $flags = @()
    if ($oldFlags) { $flags += $oldFlags }
    elseif ($env:RUSTFLAGS) { $flags += $env:RUSTFLAGS.Trim() -split '\s+' }
    $flags += "--remap-path-prefix=$PSScriptRoot=TaigaRust"
    if ($env:USERPROFILE) { $flags += "--remap-path-prefix=$env:USERPROFILE=home" }
    if ($env:CARGO_HOME) { $flags += "--remap-path-prefix=$env:CARGO_HOME=cargo" }
    $env:CARGO_ENCODED_RUSTFLAGS = $flags -join [char]31
    cargo test --locked --release
    if ($LASTEXITCODE) { throw 'Tests failed' }
    if ($TestUI) {
        cargo run --locked --release --features ui-test
        if ($LASTEXITCODE) { throw 'WebView2 test failed' }
    }
    cargo build --locked --release
    if ($LASTEXITCODE) { throw 'Build failed' }
    if (Get-Command objdump.exe -ErrorAction SilentlyContinue) {
        $imports = & objdump.exe -p 'target\release\taigarust.exe'
        if ($LASTEXITCODE) { throw 'Could not inspect release imports' }
        if ($imports -match 'DLL Name:\s*WebView2Loader\.dll') {
            throw 'Release still imports WebView2Loader.dll'
        }
    }
    Copy-Item -LiteralPath 'target\release\taigarust.exe' -Destination 'TaigaRust.exe'
} finally {
    $env:CARGO_ENCODED_RUSTFLAGS = $oldFlags
    $env:PATH = $oldPath
    $env:CARGO_HOME = $oldCargo
    $env:RUSTUP_HOME = $oldRust
    Pop-Location
}
