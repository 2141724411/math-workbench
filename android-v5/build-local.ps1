$ErrorActionPreference='Stop'
Set-Location 'D:\MathDev\MathV5'
if(-not $env:PREVIEW_KEYSTORE_PATH -or -not $env:PREVIEW_STORE_PASS -or -not $env:PREVIEW_KEY_PASS){
  throw '请先设置 PREVIEW_KEYSTORE_PATH、PREVIEW_STORE_PASS、PREVIEW_KEY_PASS（签名密钥与口令不得提交到仓库）'
}
$env:JAVA_HOME='D:\MathDev\jdk17'
$env:ANDROID_HOME='D:\MathDev\Sdk'
$env:GRADLE_USER_HOME='D:\MathDev\Gradle'
$env:PATH="$env:JAVA_HOME\bin;$env:ANDROID_HOME\platform-tools;$env:PATH"
& 'D:\MathDev\Gradle\bin-8.13\bin\gradle.bat' --console=plain :app:assembleDebug @args
exit $LASTEXITCODE
