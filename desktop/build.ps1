$ErrorActionPreference='Stop'
$root=Split-Path -Parent $PSScriptRoot
$sdk=Join-Path $PSScriptRoot 'sdk'
if(!(Test-Path $sdk)){$sdk=Join-Path $env:ProgramFiles 'Microsoft Office\root\Office16\ADDINS\Microsoft Power Query for Excel Integrated\bin'}
$compiler=Join-Path $env:SystemRoot 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$icon=Join-Path $PSScriptRoot 'lama.ico'
& $compiler /nologo /target:winexe /platform:x64 /optimize+ /codepage:65001 "/out:$root\LamaDesk.exe" "/win32icon:$icon" "/reference:$sdk\Microsoft.Web.WebView2.Core.dll" "/reference:$sdk\Microsoft.Web.WebView2.WinForms.dll" "$PSScriptRoot\LamaDesk.cs"
if($LASTEXITCODE){throw 'Compilazione fallita'}
