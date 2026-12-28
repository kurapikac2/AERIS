param([int]$Port=5223)
$ErrorActionPreference='Stop'
Set-Location (Join-Path $PSScriptRoot '..')
if(!$env:PG_BIN -and (Test-Path 'D:/PostgreSQL/19/bin/pg_ctl.exe')){$env:PG_BIN='D:/PostgreSQL/19/bin'}
if(!$env:PG_BIN){$env:PG_BIN=Split-Path (Get-Command pg_ctl.exe).Source}
& "$PSScriptRoot/postgres.ps1"
$schema='pilot_'+[guid]::NewGuid().ToString('N')
$env:PGPASSWORD=(Import-Clixml "$env:LOCALAPPDATA/Aeris/pg-55489/postgres.clixml").GetNetworkCredential().Password
function Invoke-TestQuery([string]$query) {
    & "$env:PG_BIN/psql.exe" -X -h 127.0.0.1 -p 55489 -U postgres -d aeris_test -v ON_ERROR_STOP=1 -c $query
    if($LASTEXITCODE){throw "Test database unavailable"}
}
Invoke-TestQuery "CREATE SCHEMA $schema"
$env:ConnectionStrings__Aeris=$env:AERIS_TEST_DB+";Search Path=$schema"
$env:AERIS_E2E_URL="http://127.0.0.1:$Port"
$env:Logging__LogLevel__Default='Warning'
$ml="$env:LOCALAPPDATA/Aeris/translate"
if(Test-Path "$ml/model/model.bin"){
    $env:AERIS_MODEL="$ml/model"
    $env:AERIS_SCRIPT="$PSScriptRoot/translate.py"
    $env:AERIS_PYTHON="$ml/env/Scripts/python.exe"
}
$logs=New-Item -ItemType Directory -Force ./artifacts
try{
    $server=Start-Process dotnet -WorkingDirectory (Resolve-Path src/Aeris.Api) -ArgumentList @('bin/Release/net10.0/Aeris.Api.dll','--urls',$env:AERIS_E2E_URL) -PassThru -WindowStyle Hidden -RedirectStandardOutput "$logs/test.log" -RedirectStandardError "$logs/test-error.log"
    for($i=0;$i -lt 60;$i++){
        if($server.HasExited){throw 'Server failed to start'}
        try{$state=Invoke-RestMethod "$env:AERIS_E2E_URL/api/start";break}catch{Start-Sleep -Milliseconds 200}
    }
    if(!$state.first -or $server.HasExited){throw 'Expected clean test service'}
    npm --prefix web run test:e2e
    if ($LASTEXITCODE){throw 'Test failed'}
}finally{
    if($server -and !$server.HasExited){Stop-Process -Id $server.Id; $server.WaitForExit()}
    if($schema -cmatch '^pilot_[0-9a-f]{32}$'){Invoke-TestQuery "SET client_min_messages = warning; DROP SCHEMA $schema CASCADE"}
}
