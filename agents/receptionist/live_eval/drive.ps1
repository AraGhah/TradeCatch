# Drives one spoken call through `lk agent debugger` from a script of caller lines.
# A line "WAIT n" pauses n seconds first (a caller who goes quiet, or answers late).
# Usage (from agents/receptionist, with a session started): .\live_eval\drive.ps1 live_eval\calls\<name>.txt
param([Parameter(Mandatory = $true)][string]$Script)
$env:PYTHONIOENCODING = 'utf-8'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
foreach ($line in Get-Content $Script -Encoding utf8) {
    if (-not $line.Trim() -or $line.StartsWith('#')) { continue }
    if ($line -match '^WAIT\s+([\d.]+)') { Start-Sleep -Milliseconds ([int]([double]$Matches[1] * 1000)); continue }
    lk agent debugger say $line 2>&1 | Select-Object -Skip 2 | Where-Object { $_ -notmatch 'Using (project|agent)' }
}
