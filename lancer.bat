@echo off
rem Lance Oh Hisse ! en local : interface + API sur http://localhost:%OH_HISSE_PORT%
rem Les donnees sont dans backend\oh-hisse.db ; une sauvegarde datee est faite quand la base a change (dossier sauvegardes).
rem La fenetre reste ouverte en cas de probleme : le message est lisible.
rem Avec /app (utilise par Oh Hisse.exe) : pas de navigateur ouvert ici, pas de pause ; le programme s'en charge.
rem Avec /reconstruire : l'interface est reconstruite meme si rien n'a change.
rem Tout le travail (interface, migrations, sauvegarde, serveur) est dans backend\scripts\demarrer.py : chaque etape
rem se saute quand rien n'a change, et chaque ligne du journal porte le temps ecoule depuis son debut.
setlocal
cd /d "%~dp0"
set "APP=0"
set "RECONSTRUIRE="
set "SANS_SYNCHRO="
set "SYNCHRO_FAITE=0"
if not defined OH_HISSE_PORT set "OH_HISSE_PORT=8000"
rem Usage personnel en local : pas d'ecran de connexion (le compte personnel s'ouvre directement).
rem Retirer cette ligne pour reactiver la connexion. Sans effet, et interdit, en production.
if not defined OH_HISSE_SANS_CONNEXION set "OH_HISSE_SANS_CONNEXION=1"
if /i "%~1"=="/app" set "APP=1"
if /i "%~1"=="/reconstruire" set "RECONSTRUIRE=--reconstruire"
if /i "%~2"=="/reconstruire" set "RECONSTRUIRE=--reconstruire"
echo === Oh Hisse ! === %date% %time%

netstat -ano | findstr /R /C:":%OH_HISSE_PORT% .*LISTENING" >nul
if not errorlevel 1 (
  echo.
  echo [!] Le port %OH_HISSE_PORT% est deja utilise : Oh Hisse ! tourne peut-etre deja
  echo     ^(ouvre http://localhost:%OH_HISSE_PORT%^) ou un autre programme l'occupe.
  if "%APP%"=="0" start "" http://localhost:%OH_HISSE_PORT%
  goto :fin
)

rem Premiere fois : l'environnement du serveur et l'interface installee.
if not exist backend\.venv\Scripts\python.exe goto :installer_serveur
:suite_serveur
if not exist frontend\node_modules goto :installer_interface
:suite_interface

rem Le navigateur s'ouvre quand le serveur repond, pas avant.
if "%APP%"=="0" start "" /b powershell -NoProfile -Command "for($i=0;$i -lt 90;$i++){try{Invoke-WebRequest http://localhost:%OH_HISSE_PORT%/api/docs -UseBasicParsing -TimeoutSec 1 | Out-Null;Start-Process http://localhost:%OH_HISSE_PORT%;break}catch{Start-Sleep -Milliseconds 700}}"

:demarrer
pushd backend
".venv\Scripts\python.exe" scripts\demarrer.py %RECONSTRUIRE% %SANS_SYNCHRO%
set "CODE=%errorlevel%"
popd
if "%CODE%"=="10" goto :synchroniser
goto :fin

:synchroniser
rem uv.lock ou pyproject.toml a change : on met l'environnement a jour, puis on relance une seule fois.
if "%SYNCHRO_FAITE%"=="1" (
  set "SANS_SYNCHRO=--sans-synchro"
  goto :demarrer
)
set "SYNCHRO_FAITE=1"
where uv >nul 2>nul
if errorlevel 1 (
  echo [!] "uv" est introuvable : je garde l'installation existante du serveur.
  set "SANS_SYNCHRO=--sans-synchro"
  goto :demarrer
)
echo Mise a jour du serveur...
pushd backend
set "UV_COMPILE_BYTECODE=1"
uv sync --frozen --quiet
if errorlevel 1 (
  popd
  echo [!] La mise a jour du serveur a echoue ^(pas de reseau ?^) : je garde l'installation existante.
  set "SANS_SYNCHRO=--sans-synchro"
  goto :demarrer
)
type nul > ".venv\.oh-hisse-synchro"
popd
goto :demarrer

:installer_serveur
where uv >nul 2>nul
if errorlevel 1 (
  echo.
  echo [!] Le programme "uv" est introuvable. Installe-le : https://docs.astral.sh/uv/
  echo     Puis ferme cette fenetre et relance.
  goto :fin
)
echo Installation du serveur, premiere fois seulement...
pushd backend
set "UV_COMPILE_BYTECODE=1"
uv sync --frozen --quiet
if errorlevel 1 (
  popd
  echo.
  echo [!] L'installation du serveur a echoue.
  goto :fin
)
type nul > ".venv\.oh-hisse-synchro"
popd
set "SYNCHRO_FAITE=1"
goto :suite_serveur

:installer_interface
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo [!] Node.js est introuvable. Installe-le : https://nodejs.org/
  echo     Puis ferme cette fenetre et relance.
  goto :fin
)
echo Installation de l'interface, premiere fois seulement...
pushd frontend
call npm install
popd
goto :suite_interface

:fin
if "%APP%"=="1" exit /b 1
echo.
echo Appuie sur une touche pour fermer cette fenetre.
pause >nul
