param([Parameter(Mandatory=$true)][string]$Library)
$ErrorActionPreference='Stop'
$library=(Resolve-Path -LiteralPath $Library).Path
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class WorkbenchCore {
 [DllImport(@"$Library")] public static extern int mc_abi_version();
 [DllImport(@"$Library")] public static extern ulong mc_create();
 [DllImport(@"$Library")] public static extern int mc_destroy(ulong h);
 [DllImport(@"$Library")] public static extern IntPtr mc_dispatch(ulong h,[MarshalAs(UnmanagedType.LPUTF8Str)] string req);
}
"@
function Invoke-LessonTest($method,$parameters=@{}){
  $body=@{method=$method;params=$parameters}|ConvertTo-Json -Compress -Depth 45
  $answer=[Runtime.InteropServices.Marshal]::PtrToStringUTF8([WorkbenchCore]::mc_dispatch($h,$body))|ConvertFrom-Json -AsHashtable -Depth 50
  if(-not $answer.ok){throw ($answer.error|ConvertTo-Json)}
  return $answer.data
}
$inputData=Get-Content -LiteralPath "$PSScriptRoot/../app/src/main/assets/init.json" -Raw |ConvertFrom-Json -AsHashtable
$h=[WorkbenchCore]::mc_create()
try{
 if([WorkbenchCore]::mc_abi_version() -ne 40000){throw "ABI"}
 if((Invoke-LessonTest 'setContent' $inputData).count -ne 711){throw "count"}
 $testFailures=@()
 foreach($q in $inputData.questions){
   $params=@{id=$q.id}
   if($q.type -eq 'choice'){$params.choice=$q.ans}
   elseif($q.type -eq 'fill'){$params.text=if($q.ans -is [array]){[string]$q.ans[0]}elseif($null -eq $q.ans){$q.ansText}else{[string]$q.ans}}
   else{$params.ok=$true}
   $r=Invoke-LessonTest 'submitAnswer' $params
   if(-not $r.ok){$testFailures+=$q.id}
 }
 if($testFailures.Count){throw "Incorrect result: $testFailures"}
 $id='pr2-q10'
 Invoke-LessonTest 'submitAnswer' @{id=$id;choice=0}|Out-Null
 Invoke-LessonTest 'toggleFav' @{id=$id}|Out-Null
 Invoke-LessonTest 'setNote' @{id=$id;text='复习概率 ∫ 📝'}|Out-Null
 $backup=Invoke-LessonTest 'exportBackup'
 if($backup.version -ne 4 -or $backup.state.records.Count -ne 711){throw 'backup'}
 [WorkbenchCore]::mc_destroy($h)|Out-Null
 $h=[WorkbenchCore]::mc_create()
 Invoke-LessonTest 'setContent' $inputData | Out-Null
 Invoke-LessonTest 'importBackup' @{data=$backup;mode='replace'} |Out-Null
 $state=Invoke-LessonTest 'getState'
 if($state.wrong -notcontains $id -or $state.notes[$id] -ne '复习概率 ∫ 📝' -or $state.fav -notcontains $id -or $state.records.Count -ne 711){throw 'restore'}
 foreach($n in 1,2){
   Invoke-LessonTest 'submitAnswer' @{id=$id;choice=3;mode='wrong'}|Out-Null
   if(((Invoke-LessonTest 'getState').wrong -contains $id) -ne ($n -eq 1)){throw 'wrong mode'}
 }
 'PASS: 711 submissions, V4 round trip, notes, favorites, incorrect answers, 2 correct retries'
}finally{[WorkbenchCore]::mc_destroy($h)|Out-Null}
