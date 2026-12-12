$ErrorActionPreference='Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path.Replace('\','/')
$apache = 'C:/wamp64/bin/apache/apache2.4.65'
$php = 'C:/wamp64/bin/php/php8.5.12'
$exec = "$apache/bin/httpd.exe"
$env:PATH = "$php;$apache/bin;" + $env:PATH
Set-Location -LiteralPath $root
$storage = 'C:/wamp64/sites/patrickholidays'
if (!(Test-Path -LiteralPath "$storage/private/familie.php")) { throw 'De afgeschermde familiegegevens ontbreken.' }
$env:PH_DATA="$storage/runtime"
$env:PH_FAMILY="$storage/private"
New-Item -Path "$storage/runtime" -ItemType Directory -Force | Out-Null
if (Test-Path "$storage/runtime/patrick.pid") {
   $runningPid = [int](Get-Content "$storage/runtime/patrick.pid" -TotalCount 1)
   if (Get-Process -Id $runningPid -ErrorAction SilentlyContinue) { Write-Output 'Patrick Holidays draait al op http://127.0.0.42:8086/'; exit 0 }
}
$config = @"
ServerRoot "$apache"
ServerName 127.0.0.42
Listen 127.0.0.42:8086
PidFile "$storage/runtime/patrick.pid"
ErrorLog "$storage/runtime/apache.log"
ServerSignature Off
ServerTokens Prod
LoadModule authz_core_module modules/mod_authz_core.so
LoadModule authz_host_module modules/mod_authz_host.so
LoadModule dir_module modules/mod_dir.so
LoadModule env_module modules/mod_env.so
LoadModule mime_module modules/mod_mime.so
LoadModule headers_module modules/mod_headers.so
LoadModule php_module "$php/php8apache2_4.dll"
PHPIniDir "$php"
TypesConfig conf/mime.types
DirectoryIndex index.php
DocumentRoot "$root/public"
<Directory />
    AllowOverride None
    Require all denied
</Directory>
<VirtualHost 127.0.0.42:8086>
    ServerName 127.0.0.42
    ServerAlias patrickholidays.test
    DocumentRoot "$root/public"
    <Directory "$root/public">
        Options None
        AllowOverride None
        Require ip 127.0.0.0/8
        SetEnv PATRICK_WAMP 1
        SetEnv PH_DATA "$storage/runtime"
        SetEnv PH_FAMILY "$storage/private"
        php_admin_value error_log "$storage/runtime/php.log"
        php_admin_value upload_max_filesize 16M
        php_admin_value post_max_size 52M
        php_admin_value session.save_path "$storage/runtime"
        php_admin_flag display_errors off
        <FilesMatch "\.php$">
            SetHandler application/x-httpd-php
        </FilesMatch>
    </Directory>
</VirtualHost>
"@
$conf = "$storage/runtime/holidays.conf"
[IO.File]::WriteAllText($conf,$config,[Text.UTF8Encoding]::new($false))
& $exec -t -f $conf
if($LASTEXITCODE -ne 0){throw 'Controle Apache mislukt'}
Start-Process -FilePath $exec -ArgumentList "-f ""$conf""" -WorkingDirectory "$apache/bin" -WindowStyle Hidden -RedirectStandardError "$storage/runtime/start.log"
Start-Sleep -Seconds 2
curl.exe -fsS --noproxy '*' -o NUL -w '%{http_code} http://127.0.0.42:8086/' 'http://127.0.0.42:8086/'
