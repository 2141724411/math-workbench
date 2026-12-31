param([string]$Apk='app/build/outputs/apk/debug/app-debug.apk')
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
Set-Location "$PSScriptRoot/.."
$env:JAVA_HOME='D:\MathDev\jdk17'
$bt='D:\MathDev\Sdk\build-tools\36.0.0'
$elf='D:\MathDev\Sdk\ndk\30.0.16248370\toolchains\llvm\prebuilt\windows-x86_64\bin\llvm-readelf.exe'
$signature=(& "$bt\apksigner.bat" verify --verbose --print-certs $Apk) -join [Environment]::NewLine
if($LASTEXITCODE){throw 'signature'}
if(!$signature.Contains('Verified using v2 scheme (APK Signature Scheme v2): true') -or !$signature.Contains('Verified using v3 scheme (APK Signature Scheme v3): true')){throw 'v2/v3 signature'}
if(!$signature.Contains('5462d5a0825acfa03fb994bb77dc6f11bd3c683a472a22d62bdd6d94df3811b3')){throw 'preview certificate changed'}
$signature
& "$bt\zipalign.exe" -c -P 16 4 $Apk
if($LASTEXITCODE){throw 'alignment'}
$inputApk=$Apk
if($Apk -match '[^\x00-\x7f]'){
  $inputApk=Join-Path $PWD 'app/build/check-package.apk'
  Copy-Item -LiteralPath $Apk -Destination $inputApk -Force
  if((Get-FileHash $inputApk).Hash -ne (Get-FileHash -LiteralPath $Apk).Hash){throw 'staging mismatch'}
}
$pkg=(& "$bt\aapt.exe" dump badging $inputApk) -join [Environment]::NewLine
if(!$pkg.Contains("name='com.vincent.mathworkbench.v5preview' versionCode='40003' versionName='5.0.0-preview6'") -or !$pkg.Contains("launchable-activity: name='com.vincent.mathworkbench.MainActivity'") -or !$pkg.Contains('android.permission.INTERNET')){throw 'manifest'}
$pkg.Split([char]10)|Where-Object {$_ -match '^(package|launchable-activity|sdkVersion|targetSdkVersion|native-code):'}
$archive=[IO.Compression.ZipFile]::OpenRead((Resolve-Path $Apk).Path)
try{
  $base=(Resolve-Path 'app/src/main').Path.TrimEnd('\')+'\'
  $total=0
  foreach($file in (Get-ChildItem 'app/src/main/assets' -File -Recurse)){
    $k=$file.FullName.Substring($base.Length).Replace('\','/')
    $entry=$archive.GetEntry($k)
    if(!$entry){throw "missing $k"}
    $s=$entry.Open();$sha=[Security.Cryptography.SHA256]::Create()
    try{$digest=[BitConverter]::ToString($sha.ComputeHash($s)).Replace('-','')}finally{$s.Dispose();$sha.Dispose()}
    if($digest -ne (Get-FileHash -LiteralPath $file.FullName).Hash){throw "mismatch $k"}
    if($file.Extension -in '.json','.html','.htm','.js','.webmanifest' -and [IO.File]::ReadAllText($file.FullName).Contains('workbuddy.cn')){throw "private sourceUrl remains in $k"}
    $total++
  }
  "$total assets verified"
  foreach($arch in 'arm64-v8a','armeabi-v7a','x86_64'){
    $lib=$archive.GetEntry("lib/$arch/libmathcore.so")
    $out=Join-Path $PWD "app/build/verify-$arch.so"
    [System.IO.Compression.ZipFileExtensions]::ExtractToFile($lib,$out,$true)
    $symbols=(& $elf -Ws $out) -join ' '
    foreach($m in 'nativeCreate','nativeDestroy','nativeAbiVersion','nativeDispatch'){
        if(!$symbols.Contains("Java_com_vincent_mathworkbench_core_NativeCore_$m")){throw "$arch $m"}
    }
    "$arch JNI OK"
  }
}finally{$archive.Dispose()}
"SHA256: $((Get-FileHash -LiteralPath $Apk).Hash)"

