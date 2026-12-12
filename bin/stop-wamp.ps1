$ErrorActionPreference='Stop'
$root = 'C:/wamp64/sites/patrickholidays'
$target = [int](Get-Content "$root/runtime/patrick.pid" -TotalCount 1)
$p = Get-CimInstance Win32_Process -Filter "ProcessId=$target"
if($p.Name -ne 'httpd.exe' -or !$p.CommandLine.Replace('\','/').Contains("$root/runtime/holidays.conf")){throw 'Onbekend proces. Geen wijzigingen.'}
$children = Get-CimInstance Win32_Process -Filter "ParentProcessId=$target AND Name='httpd.exe'"
Stop-Process -Id $target
foreach ($child in $children) {Stop-Process -Id $child.ProcessId -ErrorAction SilentlyContinue}
