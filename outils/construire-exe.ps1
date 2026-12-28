# Construit « Oh Hisse.exe » à la racine du dépôt : l'application (sans fenêtre noire), avec son icône.
# Aucun téléchargement : le compilateur C# est fourni avec Windows.
#   powershell -ExecutionPolicy Bypass -File outils\construire-exe.ps1
# Ferme l'application avant : Windows ne remplace pas un programme ouvert.
param([string]$Sortie = '')
$ErrorActionPreference = 'Stop'
$racine = Split-Path -Parent $PSScriptRoot
$csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if (-not (Test-Path $csc)) { throw "Compilateur C# introuvable : $csc" }

# L'icône : une étrave au soleil couchant, qui forme le « ! » de « Oh Hisse ! ». Elle est dessinée dans
# outils\lanceur\icone.svg (et icone-petite.svg, plus simple, pour 40 pixels et moins), puis rangée en neuf tailles
# dans oh-hisse.ico. Le même dessin sert d'icône d'onglet : frontend\public\favicon.svg.
$ico = Join-Path $racine 'outils\lanceur\oh-hisse.ico'
if (-not (Test-Path $ico)) { throw "Icône introuvable : $ico" }

# Le dossier du projet est mémorisé dans le programme : il fonctionne aussi copié ailleurs (le Bureau).
$memo = Join-Path $racine 'outils\lanceur\RacineDuProjet.generated.cs'
$chemin = $racine.Replace('"', '""')
Set-Content -Path $memo -Encoding UTF8 -Value ("static class RacineDuProjet { public const string Chemin = @`"" + $chemin + "`"; }")

$sortie = if ($Sortie) { $Sortie } else { Join-Path $racine 'Oh Hisse.exe' }
& $csc /nologo /target:winexe /optimize+ /r:System.Windows.Forms.dll /r:System.Drawing.dll /out:$sortie /win32icon:$ico (Join-Path $racine 'outils\lanceur\Lanceur.cs') $memo
if ($LASTEXITCODE -ne 0) { throw 'La compilation a échoué.' }
Write-Host "Construit : $sortie"
