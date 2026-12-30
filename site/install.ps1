# Installs orna, the Ornadoc program, on Windows, or updates it. In PowerShell:
#   irm https://ornadoc.com/install.ps1 | iex
# It goes to %LOCALAPPDATA%\Programs\orna, or to $env:ORNA_INSTALL_DIR, and that
# folder is added to your PATH. No administrator rights needed.
# Remove it again with https://ornadoc.com/uninstall.ps1
& {
  # throw, not exit: exit would close the terminal this runs in.
  $ErrorActionPreference = 'Stop'
  $ProgressPreference = 'SilentlyContinue' # the progress bar makes downloads many times slower
  [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

  $releases = 'https://github.com/ornadoc/ornadoc/releases/latest/download'
  $arch = if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64' -or $env:PROCESSOR_ARCHITEW6432 -eq 'ARM64') { 'arm64' } else { 'amd64' }
  $archive = "orna_windows_$arch.zip"
  $dir = if ($env:ORNA_INSTALL_DIR) { $env:ORNA_INSTALL_DIR } else { Join-Path $env:LOCALAPPDATA 'Programs\orna' }
  $dir = $dir.TrimEnd('\')

  $tmp = Join-Path ([IO.Path]::GetTempPath()) ('orna-' + [Guid]::NewGuid())
  New-Item -ItemType Directory $tmp | Out-Null
  try {
    Write-Host "Downloading $archive"
    Invoke-WebRequest "$releases/$archive" -OutFile "$tmp\$archive" -UseBasicParsing
    Invoke-WebRequest "$releases/checksums.txt" -OutFile "$tmp\checksums.txt" -UseBasicParsing
    $line = Get-Content "$tmp\checksums.txt" | Where-Object { ($_ -split '\s+')[1] -eq $archive }
    $got = (Get-FileHash "$tmp\$archive" -Algorithm SHA256).Hash
    if (-not $line -or ($line -split '\s+')[0] -ne $got) { throw "orna was not installed: the checksum of $archive is wrong. Try again in a minute" }
    Expand-Archive "$tmp\$archive" "$tmp\out"
    $new = (Get-ChildItem "$tmp\out" -Recurse -Filter orna.exe | Select-Object -First 1).FullName
    $version = & $new version
    if ($LASTEXITCODE -ne 0) { throw 'orna was not installed: the downloaded program does not run on this computer' }

    New-Item -ItemType Directory $dir -Force | Out-Null
    Copy-Item $new "$dir\orna.new.exe" -Force
    # Windows cannot replace a program that is running, but it can rename it.
    Remove-Item "$dir\orna.old.exe" -Force -ErrorAction SilentlyContinue
    if (Test-Path "$dir\orna.exe") { Move-Item "$dir\orna.exe" "$dir\orna.old.exe" -Force }
    Move-Item "$dir\orna.new.exe" "$dir\orna.exe"
    Remove-Item "$dir\orna.old.exe" -Force -ErrorAction SilentlyContinue
  } finally {
    Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue
  }
  Write-Host "Installed $version in $dir"

  # Read and written unexpanded, so entries such as %USERPROFILE%\bin stay as they are.
  $key = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey('Environment', $true)
  $path = [string]$key.GetValue('Path', '', 'DoNotExpandEnvironmentNames')
  if (($path -split ';').TrimEnd('\') -notcontains $dir) {
    $key.SetValue('Path', (@($path.TrimEnd(';'), $dir) -ne '' -join ';'), 'ExpandString')
    # Setting any variable this way tells open programs that the environment changed.
    [Environment]::SetEnvironmentVariable('ORNA_INSTALL_REFRESH', $null, 'User')
    Write-Host "Added $dir to your PATH"
  }
  $key.Close()
  if (($env:Path -split ';').TrimEnd('\') -notcontains $dir) { $env:Path = $env:Path.TrimEnd(';') + ";$dir" }

  $found = (Get-Command orna -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1).Source
  if ($found -and $found -ne "$dir\orna.exe") {
    Write-Host "Your terminal uses another orna first: $found. Remove that one to use this."
  } else {
    Write-Host 'Try it: orna new hello; orna preview hello.orna'
  }
}
