param([string]$PackUrl = 'https://raw.githubusercontent.com/TIMOYOOO/le-zoo/main/pack.toml')
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$ForgeVersion = '1.20.1-47.4.29'
$VersionId = '1.20.1-forge-47.4.29'
$ForgeUrl = "https://maven.minecraftforge.net/net/minecraftforge/forge/$ForgeVersion/forge-$ForgeVersion-installer.jar"
$JreUrl = 'https://api.adoptium.net/v3/binary/latest/17/ga/windows/x64/jre/hotspot/normal/eclipse'
$BootstrapUrl = 'https://github.com/packwiz/packwiz-installer-bootstrap/releases/download/v0.0.3/packwiz-installer-bootstrap.jar'

$Mc = Join-Path $env:APPDATA '.minecraft'
$Game = Join-Path $env:APPDATA 'LeZOO'
$Tools = Join-Path $Game '.updater'
$Profiles = Join-Path $Mc 'launcher_profiles.json'

if (-not (Test-Path $Profiles)) {
    throw "Minecraft Launcher introuvable. Installe le launcher officiel (minecraft.net), connecte-toi une fois, ferme-le, puis relance."
}
if (Get-Process MinecraftLauncher, Minecraft -ErrorAction SilentlyContinue) {
    throw "Ferme le Minecraft Launcher (et le jeu), puis relance."
}
New-Item -ItemType Directory -Force $Tools | Out-Null

# Java 17 of our own, so nothing depends on what the player has installed.
$java = Get-ChildItem (Join-Path $Tools 'jre') -Recurse -Filter java.exe -ErrorAction SilentlyContinue | Select-Object -First 1
if (-not $java) {
    Write-Host 'Telechargement de Java 17 (une seule fois)...'
    $zip = Join-Path $Tools 'jre.zip'
    Invoke-WebRequest $JreUrl -OutFile $zip -UseBasicParsing
    Expand-Archive $zip (Join-Path $Tools 'jre') -Force
    Remove-Item $zip
    $java = Get-ChildItem (Join-Path $Tools 'jre') -Recurse -Filter java.exe | Select-Object -First 1
}
$java = $java.FullName

if (-not (Test-Path (Join-Path $Mc "versions\$VersionId\$VersionId.json"))) {
    Write-Host "Installation de Forge $ForgeVersion (une seule fois)..."
    $installer = Join-Path $Tools 'forge-installer.jar'
    Invoke-WebRequest $ForgeUrl -OutFile $installer -UseBasicParsing
    Push-Location $Tools
    try {
        & $java -jar $installer --installClient $Mc | Out-Host
        if ($LASTEXITCODE -ne 0) { throw "L'installation de Forge a echoue (code $LASTEXITCODE)." }
    } finally { Pop-Location }
}

$bootstrap = Join-Path $Tools 'packwiz-installer-bootstrap.jar'
if (-not (Test-Path $bootstrap)) { Invoke-WebRequest $BootstrapUrl -OutFile $bootstrap -UseBasicParsing }
Write-Host 'Mise a jour des mods et des configs (la premiere fois peut prendre plusieurs minutes)...'
Push-Location $Game
try {
    & $java -jar $bootstrap -g -s client $PackUrl | Out-Host
    if ($LASTEXITCODE -ne 0) { throw "La mise a jour du pack a echoue (code $LASTEXITCODE)." }
} finally { Pop-Location }

# Jars absent from the pack (old versions, mods removed or added by hand) leave mods/ so they cannot clash.
$state = Get-Content (Join-Path $Game 'packwiz.json') -Raw | ConvertFrom-Json
$keep = @{}
foreach ($f in $state.cachedFiles.PSObject.Properties) {
    if ($f.Value.cachedLocation) { $keep[($f.Value.cachedLocation -replace '\\', '/').ToLower()] = $true }
}
$out = Join-Path $Game 'mods_retires'
foreach ($jar in Get-ChildItem (Join-Path $Game 'mods') -Filter *.jar -File) {
    if (-not $keep.ContainsKey("mods/$($jar.Name)".ToLower())) {
        New-Item -ItemType Directory -Force $out | Out-Null
        Move-Item $jar.FullName (Join-Path $out $jar.Name) -Force
        Write-Host "Retire : $($jar.Name) (deplace dans mods_retires)"
    }
}

# "Le ZOO" profile in the official launcher; RAM is set once, the player may change it afterwards.
$json = Get-Content $Profiles -Raw | ConvertFrom-Json
if (-not $json.profiles) { $json | Add-Member profiles ([pscustomobject]@{}) }
$now = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ss.fffZ')
$p = $json.profiles.lezoo
if (-not $p) {
    $ram = [math]::Floor((Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory / 1GB)
    $xmx = [math]::Max(4, [math]::Min(10, [math]::Floor($ram / 2)))
    $p = [pscustomobject]@{
        name = 'Le ZOO'; type = 'custom'; icon = 'Furnace'; created = $now
        javaArgs = "-Xmx${xmx}G -Xms2G -XX:+UseG1GC -XX:MaxGCPauseMillis=50"
    }
    $json.profiles | Add-Member lezoo $p
}
$p | Add-Member lastVersionId $VersionId -Force
$p | Add-Member gameDir $Game -Force
$p | Add-Member lastUsed $now -Force
[IO.File]::WriteAllText($Profiles, ($json | ConvertTo-Json -Depth 32), (New-Object Text.UTF8Encoding $false))

Write-Host ''
Write-Host 'Le ZOO est pret. Ouvre le Minecraft Launcher, choisis le profil "Le ZOO" a cote du bouton Jouer, et lance.' -ForegroundColor Green
