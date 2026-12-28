# Optional offline translation. Fetches weights only, never uploads text.
$ErrorActionPreference='Stop'
$ml="$env:LOCALAPPDATA/Aeris/translate"
New-Item -ItemType Directory -Force "$ml/model"|Out-Null
if(!(Test-Path "$ml/env/Scripts/python.exe")){
    py -3.12 -m venv "$ml/env"
    if($LASTEXITCODE){throw 'Python 3.12 required'}
}
& "$ml/env/Scripts/python.exe" -m pip install --disable-pip-version-check ctranslate2==4.9.5 sentencepiece==0.2.3
if($LASTEXITCODE){throw 'Could not install translation libraries'}
$source='https://huggingface.co/jncraton/m2m100_418M-ct2-int8/resolve/7c1b2620a4e58dacecbd8bf89cfd6da7eb9eb7b0'
$files=@{
  'model.bin'='D6703DD9F920FF896E45C3D97B490761BED5944937B90BBE6A7245F5652542D4'
  'config.json'='4244772990E30069563E3DDFB4AD6DC95BDFD2AC3DE667EA8858C9B0A8433FA8'
  'sentencepiece.bpe.model'='D8F7C76ED2A5E0822BE39F0A4F95A55EB19C78F4593CE609E2EDBC2AEA4D380A'
  'shared_vocabulary.json'='7EB5D0FF184C6095C7C10F9911C0AEA492250ABD12854F9C3D787C64B1C6397E'
}
foreach($file in $files.Keys){
    $target="$ml/model/$file"
    if((Test-Path $target) -and (Get-FileHash $target).Hash -eq $files[$file]){continue}
    curl.exe -fsSL --retry 2 "$source/$file" -o "$target.part"
    if($LASTEXITCODE -or (Get-FileHash "$target.part").Hash -ne $files[$file]){throw "Invalid model file $file"}
    Move-Item -LiteralPath "$target.part" -Destination $target -Force
}
