[CmdletBinding()]
param(
    [string]$Server,
    [switch]$Setup,
    [switch]$CheckOnly
)

$ErrorActionPreference = 'Stop'
$repository = 'https://github.com/MathiasBryggerHansen/JuiceRush.git'
$sshOptions = @('-o', 'BatchMode=yes', '-o', 'StrictHostKeyChecking=yes', '-o', 'ConnectTimeout=10')

function Invoke-JuiceGit {
    & git @args
    if ($LASTEXITCODE -ne 0) { throw "git $($args[0]) failed." }
}

Push-Location (Split-Path -Parent $PSScriptRoot)
$archive = Join-Path ([IO.Path]::GetTempPath()) "juicerush-$([guid]::NewGuid()).tar.gz"
$upload = $null
try {
    if (!$CheckOnly) {
        if (!$Server) { $Server = & git config --local --get juicerush.server }
        if ($Server -cnotmatch '^[a-zA-Z0-9_][a-zA-Z0-9._-]*@[a-zA-Z0-9][a-zA-Z0-9.-]*$' -or !$Server) {
            throw 'Pass -Server user@host or configure git config --local juicerush.server user@host.'
        }
        $targets = @(Invoke-JuiceGit remote get-url --push --all origin)
        if ($targets.Count -ne 1 -or $targets[0] -cne $repository) { throw "Expected origin to push to $repository." }
        if ((Invoke-JuiceGit branch --show-current) -cne 'main' -or (Invoke-JuiceGit status --porcelain)) {
            throw 'Deploy from a clean main branch. Review and commit changes first.'
        }
        $revision = Invoke-JuiceGit rev-parse --verify HEAD
    }

    & npm.cmd test
    if ($LASTEXITCODE) { throw 'Tests failed.' }
    & npm.cmd run build
    if ($LASTEXITCODE) { throw 'Build failed.' }
    & tar -czf $archive -C dist index.html assets
    if ($LASTEXITCODE) { throw 'Could not package the game.' }
    $digest = (Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($CheckOnly) {
        Write-Host "Local checks passed. Archive SHA256 $digest. No push or upload."
        return
    }
    if ((Invoke-JuiceGit status --porcelain) -or (Invoke-JuiceGit rev-parse HEAD) -ne $revision) {
        throw 'Files or commit changed during the build. Run again.'
    }

    $path = & ssh @sshOptions $Server 'mktemp /tmp/juicerush.XXXXXXXXXX'
    if ($LASTEXITCODE -or !$path -or $path -cnotmatch '^/tmp/juicerush\.[a-zA-Z0-9]{10}$') {
        throw 'Could not allocate a temporary upload on the server.'
    }
    $upload = $path
    & scp @sshOptions $archive "${Server}:$upload"
    if ($LASTEXITCODE) { throw 'Upload failed.' }
    Invoke-JuiceGit push origin "${revision}:refs/heads/main"

    $mode = if ($Setup) { 'setup' } else { 'update' }
    # Strip Windows line endings before Bash reads the script.
    Get-Content -Raw -LiteralPath "$PSScriptRoot/publish.sh" |
        & ssh @sshOptions $Server "tr -d '\r' | bash -se -- $upload $digest $revision $mode"
    if ($LASTEXITCODE) { throw 'Server deployment failed. See the messages above.' }
} finally {
    if ($upload) { & ssh @sshOptions $Server "rm -f -- $upload" }
    Remove-Item -LiteralPath $archive -Force -ErrorAction SilentlyContinue
    Pop-Location
}
