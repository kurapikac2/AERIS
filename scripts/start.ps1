param([switch]$TestDatabase,[switch]$NoBuild,[int]$Port=5218)
$ErrorActionPreference='Stop'
Set-Location (Join-Path $PSScriptRoot '..')
if(!$env:PG_BIN -and (Test-Path 'D:/PostgreSQL/19/bin/pg_ctl.exe')){$env:PG_BIN='D:/PostgreSQL/19/bin'}
if(!$env:ConnectionStrings__Aeris){& "$PSScriptRoot/postgres.ps1"}
if($TestDatabase){
    if($env:AERIS_TEST_DB -notmatch 'Database=aeris_test$'){throw 'An isolated test database is required'}
    $env:ConnectionStrings__Aeris=$env:AERIS_TEST_DB
}
$ml="$env:LOCALAPPDATA/Aeris/translate"
if(Test-Path "$ml/model/model.bin"){
    $env:AERIS_MODEL="$ml/model"
    $env:AERIS_SCRIPT="$PSScriptRoot/translate.py"
    $env:AERIS_PYTHON="$ml/env/Scripts/python.exe"
}
if(!$NoBuild){
    npm --prefix web ci
    if($LASTEXITCODE){throw 'npm ci failed'}
    npm --prefix web run build
    if($LASTEXITCODE){throw 'Frontend failed'}
    dotnet build src/Aeris.Api -c Release
    if($LASTEXITCODE){throw 'Server failed'}
}
$env:Logging__LogLevel__Default='Warning'
Set-Location src/Aeris.Api
dotnet bin/Release/net10.0/Aeris.Api.dll --urls "http://127.0.0.1:$Port"
