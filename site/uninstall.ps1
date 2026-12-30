# Removes the orna that https://ornadoc.com/install.ps1 installed, and its folder from your PATH:
#   irm https://ornadoc.com/uninstall.ps1 | iex
# If you installed to another folder, set $env:ORNA_INSTALL_DIR to it first.
# Your documents, plugins and settings stay.
& {
  $ErrorActionPreference = 'Stop'
  $dir = if ($env:ORNA_INSTALL_DIR) { $env:ORNA_INSTALL_DIR } else { Join-Path $env:LOCALAPPDATA 'Programs\orna' }
  $dir = $dir.TrimEnd('\')

  if (Test-Path "$dir\orna.exe") {
    Remove-Item "$dir\orna.exe" -Force # fails while orna is running
    Remove-Item "$dir\orna.old.exe" -Force -ErrorAction SilentlyContinue
    if (-not (Get-ChildItem $dir -Force)) { Remove-Item $dir }
    Write-Host "Removed $dir\orna.exe"
  } else {
    Write-Host "There is no orna in $dir"
  }

  # A folder that still has other programs in it stays on the PATH.
  if (-not (Test-Path $dir)) {
    $key = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey('Environment', $true)
    $path = [string]$key.GetValue('Path', '', 'DoNotExpandEnvironmentNames')
    $left = @($path -split ';' | Where-Object { $_.TrimEnd('\') -ne $dir }) -join ';'
    if ($left -ne $path) {
      $key.SetValue('Path', $left, 'ExpandString')
      [Environment]::SetEnvironmentVariable('ORNA_INSTALL_REFRESH', $null, 'User') # tells open programs
      Write-Host "Removed $dir from your PATH"
    }
    $key.Close()
    $env:Path = @($env:Path -split ';' | Where-Object { $_.TrimEnd('\') -ne $dir }) -join ';'
  }

  $found = (Get-Command orna -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1).Source
  if ($found) { Write-Host "Another orna is still installed, not by this script: $found" }

  foreach ($data in @(
      @('Your plugins, also used by the Ornadoc Viewer, are', "$env:APPDATA\orna"),
      @('The build cache is', "$env:LOCALAPPDATA\orna"))) {
    if (Test-Path $data[1]) {
      Write-Host "$($data[0]) still in $($data[1]). To delete it:"
      Write-Host "  Remove-Item -Recurse '$($data[1])'"
    }
  }
}
