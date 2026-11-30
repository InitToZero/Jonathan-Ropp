# Set up the Windows development tools used by this repository.
# Run from the repository root in a non-elevated PowerShell window:
#   .\setup\first-time-setup.ps1
#
# Requirements / manual steps:
# - Windows 10/11 with winget (Microsoft App Installer) and an internet connection.
#   If winget is missing, install/update "App Installer" from the Microsoft Store.
# - Scoop is bootstrapped for the current user. This script may ask permission to set
#   the current user's PowerShell execution policy to RemoteSigned, as Scoop requires.
# - Docker Desktop may request administrator permission. After it installs, launch it,
#   accept its terms, enable WSL 2 integration if prompted, and restart Windows if asked.
# - To use a linked Supabase project, run `supabase login` and
#   `supabase link --project-ref YOUR_PROJECT_REF` yourself. Do not put credentials here.
# - To run the local Supabase stack, start Docker Desktop first, then run `supabase start`.
# - In VS Code, install the Deno extension if you plan to edit Supabase Edge Functions.

$ErrorActionPreference = "Stop"

function Test-CommandAvailable {
    param([Parameter(Mandatory = $true)][string]$Name)
    return $null -ne (Get-Command $Name -ErrorAction SilentlyContinue)
}

function Invoke-CheckedCommand {
    param(
        [Parameter(Mandatory = $true)][string]$FilePath,
        [Parameter(Mandatory = $true)][string[]]$Arguments
    )

    & $FilePath @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "'$FilePath $($Arguments -join ' ')' failed with exit code $LASTEXITCODE."
    }
}

function Refresh-ProcessPath {
    $machinePath = [Environment]::GetEnvironmentVariable("Path", "Machine")
    $userPath = [Environment]::GetEnvironmentVariable("Path", "User")
    $scoopShims = Join-Path $HOME "scoop\shims"
    $nodePath = Join-Path $env:ProgramFiles "nodejs"
    $dockerPaths = @(
        (Join-Path $env:ProgramFiles "Docker\Docker\resources\bin"),
        (Join-Path $env:LOCALAPPDATA "Programs\DockerDesktop\resources\bin")
    )

    $entries = @($machinePath, $userPath, $env:Path, $scoopShims, $nodePath) + $dockerPaths |
        Where-Object { -not [string]::IsNullOrWhiteSpace($_) }
    $env:Path = $entries -join ";"
}

if (-not $IsWindows -and $env:OS -ne "Windows_NT") {
    throw "This setup script is for Windows."
}

if (-not (Test-CommandAvailable "winget")) {
    throw "winget is not available. Install or update 'App Installer' from the Microsoft Store, then run this script again."
}

if (-not (Test-CommandAvailable "scoop")) {
    $currentPolicy = Get-ExecutionPolicy -Scope CurrentUser
    if ($currentPolicy -notin @("RemoteSigned", "Unrestricted", "Bypass")) {
        Write-Host "Scoop requires the CurrentUser execution policy to allow locally installed PowerShell scripts."
        $confirmation = Read-Host "Set it to RemoteSigned for your Windows user? [Y/N]"
        if ($confirmation -notmatch "^(Y|YES)$") {
            throw "Scoop was not installed. Re-run this script and allow the execution-policy change to continue."
        }

        Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser -Force
        if ((Get-ExecutionPolicy -Scope CurrentUser) -ne "RemoteSigned") {
            throw "Could not set the CurrentUser execution policy. A machine or group policy may be overriding it."
        }
    }
    if ((Get-ExecutionPolicy) -in @("Restricted", "AllSigned")) {
        throw "The effective PowerShell execution policy blocks Scoop. Review the policy with your administrator, then run this script again."
    }

    Write-Host "Installing Scoop for the current user..."
    Invoke-RestMethod -Uri "https://get.scoop.sh" | Invoke-Expression
}

Refresh-ProcessPath
if (-not (Test-CommandAvailable "scoop")) {
    throw "Scoop installation did not make the 'scoop' command available. Restart PowerShell and run this script again."
}

if (-not (Test-CommandAvailable "git")) {
    Write-Host "Installing Git with Scoop..."
    Invoke-CheckedCommand "scoop" @("install", "git")
    Refresh-ProcessPath
}

Write-Host "Adding the official Supabase Scoop bucket if needed..."
$bucketList = & scoop bucket list
if ($LASTEXITCODE -ne 0) {
    throw "Could not list Scoop buckets."
}
if ($bucketList -notmatch "(?m)^supabase\s") {
    Invoke-CheckedCommand "scoop" @("bucket", "add", "supabase", "https://github.com/supabase/scoop-bucket.git")
}

foreach ($package in @(
    @{ Command = "deno"; Name = "Deno" },
    @{ Command = "supabase"; Name = "Supabase CLI" }
)) {
    if (-not (Test-CommandAvailable $package.Command)) {
        Write-Host "Installing $($package.Name) with Scoop..."
        Invoke-CheckedCommand "scoop" @("install", $package.Command)
        Refresh-ProcessPath
    } else {
        Write-Host "$($package.Name) is already installed."
    }
}

if (-not (Test-CommandAvailable "node") -or -not (Test-CommandAvailable "npm")) {
    Write-Host "Installing Node.js LTS (includes npm) with winget..."
    Invoke-CheckedCommand "winget" @(
        "install",
        "--exact",
        "--id", "OpenJS.NodeJS.LTS",
        "--source", "winget",
        "--accept-package-agreements",
        "--accept-source-agreements"
    )
    Refresh-ProcessPath
} else {
    Write-Host "Node.js and npm are already installed."
}

$dockerDesktopPaths = @(
    (Join-Path $env:ProgramFiles "Docker\Docker\Docker Desktop.exe"),
    (Join-Path $env:LOCALAPPDATA "Programs\DockerDesktop\Docker Desktop.exe")
)
$dockerDesktopInstalled = @($dockerDesktopPaths | Where-Object { Test-Path $_ }).Count -gt 0

if (-not $dockerDesktopInstalled) {
    Write-Host "Installing Docker Desktop with winget..."
    Invoke-CheckedCommand "winget" @(
        "install",
        "--exact",
        "--id", "Docker.DockerDesktop",
        "--source", "winget",
        "--accept-package-agreements",
        "--accept-source-agreements"
    )
    Refresh-ProcessPath
} else {
    Write-Host "Docker Desktop is already installed."
}

foreach ($command in @("git", "deno", "supabase", "node", "npm")) {
    if (-not (Test-CommandAvailable $command)) {
        throw "'$command' is not available yet. Restart PowerShell and run this script again."
    }
}

$testsDirectory = Join-Path $PSScriptRoot "..\tests"
if (-not (Test-Path (Join-Path $testsDirectory "package.json"))) {
    throw "Could not find tests\package.json. Run this script from a complete repository checkout."
}

Write-Host "Installing the project's Playwright test dependencies..."
Push-Location $testsDirectory
try {
    Invoke-CheckedCommand "npm" @("install")
    Invoke-CheckedCommand "npx" @("playwright", "install", "chromium")
} finally {
    Pop-Location
}

if (Test-CommandAvailable "docker") {
    & docker info *> $null
    if ($LASTEXITCODE -ne 0) {
        Write-Host "Docker is installed but its engine is not running. Launch Docker Desktop before running 'supabase start'."
    }
}

Write-Host ""
Write-Host "Setup finished. Installed tools:"
Write-Host "  Git:          $(git --version)"
Write-Host "  Deno:         $(deno --version | Select-Object -First 1)"
Write-Host "  Supabase CLI: $(supabase --version)"
Write-Host "  Node.js:      $(node --version)"
Write-Host "  npm:          $(npm --version)"
if (Test-CommandAvailable "docker") {
    Write-Host "  Docker:       $(docker --version)"
} else {
    Write-Host "  Docker:       CLI not found in this PowerShell session; restart Windows or PowerShell after Docker Desktop finishes installing."
}
Write-Host ""
Write-Host "Run tests from the tests folder with: npm test"
Write-Host "For local Supabase development, start Docker Desktop and run: supabase start"