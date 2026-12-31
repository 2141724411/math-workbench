param([string]$Apk='app/build/outputs/apk/debug/app-debug.apk',[string]$OldApk='D:\高数平台\Android-V5-交付\Preview4\MathWorkbench-V5-preview4.apk')
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
Set-Location "$PSScriptRoot/.."
New-Item -ItemType Directory -Force 'app/build/boot-test'|Out-Null
function Export-MobilePage([string]$File,[string]$Name){
  $archive=[IO.Compression.ZipFile]::OpenRead((Resolve-Path -LiteralPath $File).Path)
  try{
    $reader=[IO.StreamReader]::new($archive.GetEntry("assets/mobile-index.json").Open())
    try{$map=$reader.ReadToEnd()|ConvertFrom-Json;$path=$map.PSObject.Properties['mobile.html'].Value}finally{$reader.Dispose()}
    $entry=$archive.GetEntry("assets/$path")
    [IO.Compression.ZipFileExtensions]::ExtractToFile($entry,"$PWD/app/build/boot-test/$Name", $true)
  }finally{$archive.Dispose()}
}
Export-MobilePage $OldApk 'old.html'
Export-MobilePage $Apk 'boot.html'
node tools/check-boot.cjs
if($LASTEXITCODE){throw 'APK entry smoke failed'}

