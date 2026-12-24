# Installs the latest YumeCord release in Discord

& {
    $ErrorActionPreference = "Stop"
    $ProgressPreference = "SilentlyContinue"

    function Save-LatestRelease($Repository, $Filter, $Folder) {
        New-Item -ItemType Directory $Folder -Force | Out-Null
        $release = Invoke-RestMethod "https://api.github.com/repos/$Repository/releases/latest"
        $assets = @($release.assets | Where-Object { $_.name -like $Filter })
        if (-not $assets) { throw "The latest release of $Repository has no files. Try again later." }

        foreach ($asset in $assets) {
            $file = Join-Path $Folder $asset.name
            Invoke-WebRequest $asset.browser_download_url -OutFile $file -UseBasicParsing
            if ((Get-Item $file).Length -ne $asset.size) { throw "$($asset.name) was not downloaded completely. Try again." }
        }
        $release.name
    }

    $vencord = if ($env:VENCORD_USER_DATA_DIR) { $env:VENCORD_USER_DATA_DIR } else { Join-Path $env:APPDATA "Vencord" }
    $dist = Join-Path $vencord "dist"
    $discords = @("Discord", "DiscordPTB", "DiscordCanary" |
        ForEach-Object { Join-Path $env:LOCALAPPDATA $_ } |
        Where-Object { Test-Path "$_\app-*\resources" })
    if (-not $discords) { throw "Discord was not found. Install it from https://discord.com/download first." }

    $temp = Join-Path ([IO.Path]::GetTempPath()) ([Guid]::NewGuid())
    try {
        Write-Host "Downloading YumeCord..."
        $name = Save-LatestRelease "Yume-13/YumeCord" "*" "$temp\dist"
        Save-LatestRelease "Vencord/Installer" "VencordInstallerCli.exe" $temp | Out-Null
        # Without this file, a package.json in a parent folder could change how Discord loads Vencord
        Set-Content "$temp\dist\package.json" "{}"

        $selected = foreach ($discord in $discords) {
            $question = "Install in $(Split-Path $discord -Leaf)?"
            $isRunning = Get-Process | Where-Object { $_.Path -like "$discord\*" }
            if ($isRunning) { $question += " It is open and will be restarted. Calls will end and unsent messages may be lost." }

            if (($discords.Count -eq 1 -and -not $isRunning) -or (Read-Host "$question [y/n]") -like "y*") { $discord }
        }
        if (-not $selected) {
            Write-Host "Nothing was installed."
            return
        }

        try {
            if (Test-Path $dist) { Copy-Item $dist "$temp\old" -Recurse }
            New-Item -ItemType Directory $dist -Force | Out-Null
            Copy-Item "$temp\dist\*" $dist -Force
        } catch {
            # Put back what was already replaced, so that old and new files are never mixed
            foreach ($file in Get-ChildItem "$temp\old" -ErrorAction SilentlyContinue) {
                try { Copy-Item $file.FullName $dist -Force } catch { }
            }
            throw "The files in $dist could not be replaced. Quit Discord completely and try again. $_"
        }

        foreach ($discord in $selected) {
            $start = New-Object Diagnostics.ProcessStartInfo "$temp\VencordInstallerCli.exe", "-install -location `"$discord`""
            $start.UseShellExecute = $false
            # Makes Vencord's installer use the files from above instead of downloading its own
            $start.EnvironmentVariables["VENCORD_DEV_INSTALL"] = "1"
            $start.EnvironmentVariables["VENCORD_USER_DATA_DIR"] = $vencord

            $installer = [Diagnostics.Process]::Start($start)
            $installer.WaitForExit()
            if ($installer.ExitCode -ne 0) { throw "YumeCord was not installed in $(Split-Path $discord -Leaf). The reason is shown above." }
        }

        Write-Host "$name is installed. Start Discord if it is not open, then turn on AdBlocker in Settings > Vencord > Plugins."
    } finally {
        Remove-Item $temp -Recurse -Force -ErrorAction SilentlyContinue
    }
}
