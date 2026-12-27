# Avvia "Prova tatuaggio" su questo computer: un piccolo server che risponde solo da qui (localhost), senza installare nulla.
# Serve perche' il browser non lascia usare AI, archivio e collegamento a Gemini a una pagina aperta come semplice file.
param([switch]$SenzaBrowser)
$ErrorActionPreference = 'Stop'
$porta = 8765   # non cambiarla: progetti e chiave di Gemini sono legati a questo indirizzo
$url = "http://localhost:$porta/"
$radice = [IO.Path]::GetFullPath($PSScriptRoot)
$tipi = @{ '.html' = 'text/html; charset=utf-8'; '.css' = 'text/css; charset=utf-8'; '.js' = 'text/javascript; charset=utf-8'; '.mjs' = 'text/javascript; charset=utf-8'; '.wasm' = 'application/wasm'; '.json' = 'application/json'; '.webmanifest' = 'application/manifest+json'; '.jpg' = 'image/jpeg'; '.png' = 'image/png'; '.svg' = 'image/svg+xml'; '.woff2' = 'font/woff2'; '.txt' = 'text/plain; charset=utf-8' }
$regole = [ordered]@{}
$globali = $false
foreach ($r in [IO.File]::ReadAllLines((Join-Path $radice '_headers'))) {
  if ($r -match '^\S') { $globali = $r.Trim() -eq '/*' } elseif ($globali -and $r -match '^\s+([^:]+):\s*(.+)$') { $regole[$Matches[1]] = $Matches[2] }
}

function Apri {
  if ($SenzaBrowser) { return }
  # finestra propria, senza schede: prima Edge (c'e' in ogni Windows), poi Chrome, altrimenti il browser predefinito
  foreach ($exe in 'msedge.exe', 'chrome.exe') {
    foreach ($ramo in 'HKCU:', 'HKLM:') {
      $k = "$ramo\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\$exe"
      if (Test-Path $k) { $p = (Get-Item $k).GetValue(''); if ($p) { $p = $p.Trim('"'); if (Test-Path $p) { Start-Process -FilePath $p -ArgumentList "--app=$url"; return } } }
    }
  }
  Start-Process $url
}

# Se una copia e' gia' aperta (magari di una versione vecchia) le si chiede di chiudersi, poi parte questa.
try { $w = [Net.WebRequest]::Create($url + '__ferma'); $w.Method = 'POST'; $w.ContentLength = 0; $w.Timeout = 1500; $w.Proxy = $null; $w.Headers.Add('X-Prova-Tatuaggio', '1'); $w.GetResponse().Close(); Start-Sleep -Milliseconds 600 } catch { }

$s = New-Object Net.HttpListener
$s.Prefixes.Add($url)
try { $s.Start() } catch {
  Write-Host ''
  Write-Host "  Non riesco ad avviare l'app: l'indirizzo $url e' occupato da un altro programma." -ForegroundColor Yellow
  Write-Host "  Riavvia il computer e riprova."
  if (-not $SenzaBrowser) { Read-Host '  Premi Invio per chiudere' }
  exit 1
}
try { $Host.UI.RawUI.WindowTitle = 'Prova tatuaggio' } catch { }
Write-Host ''
Write-Host '  Prova tatuaggio e'' in funzione.' -ForegroundColor Green
Write-Host "  Indirizzo: $url (funziona solo su questo computer)"
Write-Host ''
Write-Host '  Lascia aperta questa finestra mentre usi l''app: puoi ridurla a icona.'
Write-Host '  Per spegnere tutto, chiudila. I progetti restano salvati.'
Apri

$ferma = $false
while (-not $ferma) {
  $c = $s.GetContext(); $q = $c.Request; $a = $c.Response
  try {
    foreach ($k in $regole.Keys) { $a.Headers[$k] = $regole[$k] }
    $a.Headers['Cache-Control'] = 'no-cache'
    $p = [Uri]::UnescapeDataString($q.Url.AbsolutePath)
    if ($p -eq '/__ferma') { if ($q.HttpMethod -eq 'POST' -and $q.Headers['X-Prova-Tatuaggio'] -eq '1') { $a.StatusCode = 204; $ferma = $true } else { $a.StatusCode = 403 }; continue }
    if ($q.HttpMethod -ne 'GET' -and $q.HttpMethod -ne 'HEAD') { $a.StatusCode = 405; continue }
    if ($p.EndsWith('/')) { $p += 'index.html' }
    $f = [IO.Path]::GetFullPath((Join-Path $radice $p.TrimStart('/')))
    $tipo = $tipi[[IO.Path]::GetExtension($f).ToLower()]
    if (-not $tipo -or -not $f.StartsWith($radice + [IO.Path]::DirectorySeparatorChar) -or -not [IO.File]::Exists($f)) { $a.StatusCode = 404; continue }
    $a.ContentType = $tipo
    $b = [IO.File]::ReadAllBytes($f)
    $a.ContentLength64 = $b.Length
    if ($q.HttpMethod -eq 'GET') { $a.OutputStream.Write($b, 0, $b.Length) }
  } catch { } finally { try { $a.Close() } catch { } } # il browser puo' interrompere una richiesta: non e' un errore
}
Start-Sleep -Milliseconds 200
$s.Stop()
