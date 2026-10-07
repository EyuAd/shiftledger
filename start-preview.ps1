$projectDirectory = Split-Path -Parent $MyInvocation.MyCommand.Path
$runtimeNode = Join-Path $env:USERPROFILE '.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe'
if (!(Test-Path -LiteralPath $runtimeNode)) { $runtimeNode = (Get-Command node -ErrorAction Stop).Source }
Set-Location -LiteralPath $projectDirectory
& $runtimeNode .\node_modules\expo\bin\cli start --web --port 8082
