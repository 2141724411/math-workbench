$ErrorActionPreference='Stop'
Set-Location "$PSScriptRoot/.."
$cache='D:\MathDev\Gradle\caches\modules-2\files-2.1'
$k=Get-ChildItem "$cache\org.jetbrains.kotlin\kotlin-stdlib\2.0.21" -Recurse -Filter 'kotlin-stdlib-2.0.21.jar'|Select-Object -First 1
$g=Get-ChildItem "$cache\com.google.code.gson\gson" -Recurse -Filter 'gson-*.jar'|Select-Object -First 1
& 'D:\MathDev\jdk17\bin\java.exe' '-Dfile.encoding=UTF-8' -cp "app/build/tmp/kotlin-classes/debug;$($k.FullName);$($g.FullName)" tools/CheckOffline.java app/build/outputs/apk/debug/app-debug.apk
if($LASTEXITCODE){throw 'offline test failed'}
