param([string]$PackUrl = 'https://raw.githubusercontent.com/TIMOYOOO/le-zoo/main/pack.toml')
$ErrorActionPreference = 'Stop'
$BootstrapUrl = 'https://github.com/packwiz/packwiz-installer-bootstrap/releases/download/v0.0.3/packwiz-installer-bootstrap.jar'
$Here = $PSScriptRoot
$Saved = Join-Path $Here 'instance.txt'

function Find-Instance {
    if (Test-Path $Saved) {
        $p = (Get-Content $Saved -Raw).Trim()
        if (Test-Path (Join-Path $p 'minecraftinstance.json')) { return $p }
    }
    $p = Join-Path $env:USERPROFILE 'curseforge\minecraft\Instances\Le ZOO'
    if (Test-Path (Join-Path $p 'minecraftinstance.json')) { return $p }
    Add-Type -AssemblyName System.Windows.Forms
    $d = New-Object System.Windows.Forms.FolderBrowserDialog
    $d.Description = 'Choisis le dossier de ton instance CurseForge "Le ZOO" (celui qui contient mods et config)'
    if ($d.ShowDialog() -ne 'OK') { throw 'Aucun dossier choisi.' }
    return $d.SelectedPath
}

function Find-Java {
    $cf = Join-Path $env:USERPROFILE 'curseforge\minecraft\Install\java'
    foreach ($n in 'java-runtime-gamma', 'Jre_21', 'java-runtime-delta') {
        $j = Join-Path $cf "$n\bin\java.exe"
        if (Test-Path $j) { return $j }
    }
    $j = Get-Command java -ErrorAction SilentlyContinue
    if ($j) { return $j.Source }
    throw "Java introuvable. Lance une fois Minecraft depuis CurseForge, puis relance la mise a jour."
}

$instance = Find-Instance
Set-Content $Saved $instance
$java = Find-Java
$bootstrap = Join-Path $Here 'packwiz-installer-bootstrap.jar'
if (-not (Test-Path $bootstrap)) {
    Write-Host 'Telechargement de packwiz-installer...'
    Invoke-WebRequest $BootstrapUrl -OutFile $bootstrap -UseBasicParsing
}

Write-Host "Instance : $instance"
Write-Host 'Mise a jour des mods et des configs (la premiere fois peut prendre plusieurs minutes)...'
Push-Location $instance
try {
    & $java -jar $bootstrap -g -s client $PackUrl
    if ($LASTEXITCODE -ne 0) {
        throw "Echec (code $LASTEXITCODE). Si un message 'Please go to ... and save this file to ...' est au-dessus : ce mod refuse les telechargements automatiques, ouvre le lien, telecharge le fichier et mets-le a l'endroit indique, puis relance."
    }
} finally { Pop-Location }

# Jars absent from the pack (old versions, mods removed or added by hand) leave mods/ so they cannot clash.
$state = Get-Content (Join-Path $instance 'packwiz.json') -Raw | ConvertFrom-Json
$keep = @{}
foreach ($f in $state.cachedFiles.PSObject.Properties) {
    if ($f.Value.cachedLocation) { $keep[($f.Value.cachedLocation -replace '\\', '/').ToLower()] = $true }
}
$mods = Join-Path $instance 'mods'
$out = Join-Path $instance 'mods_retires'
foreach ($jar in Get-ChildItem $mods -Filter *.jar -File) {
    if (-not $keep.ContainsKey("mods/$($jar.Name)".ToLower())) {
        New-Item -ItemType Directory -Force $out | Out-Null
        Move-Item $jar.FullName (Join-Path $out $jar.Name) -Force
        Write-Host "Retire : $($jar.Name) (deplace dans mods_retires)"
    }
}
Write-Host ''
Write-Host 'Le ZOO est a jour. Tu peux lancer le jeu depuis CurseForge.' -ForegroundColor Green
