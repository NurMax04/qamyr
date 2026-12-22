<#
  Жергілікті сервер. Іске қосу: start.cmd (немесе powershell -ExecutionPolicy Bypass -File serve.ps1)
  3D модельдер мен ES-модульдер тек http арқылы ашылады, сондықтан index.html-ді екі рет басу жеткіліксіз.
#>
param([int]$Port = 5200, [string]$Root = $PSScriptRoot)

$types = @{
  '.html' = 'text/html; charset=utf-8'; '.css' = 'text/css; charset=utf-8'
  '.js' = 'text/javascript; charset=utf-8'; '.svg' = 'image/svg+xml'
  '.json' = 'application/json'; '.webmanifest' = 'application/manifest+json'
  '.xml' = 'application/xml'; '.txt' = 'text/plain; charset=utf-8'
  '.png' = 'image/png'; '.jpg' = 'image/jpeg'; '.webp' = 'image/webp'; '.ico' = 'image/x-icon'
}
$rootFull = [IO.Path]::GetFullPath($Root)

$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://localhost:$Port/")
$listener.Start()
Write-Host "Qamyr: http://localhost:$Port/  (Ctrl+C — остановить)"

function Send-File($ctx, [string]$file, [int]$status) {
  $bytes = [IO.File]::ReadAllBytes($file)
  $ext = [IO.Path]::GetExtension($file).ToLower()
  $ctx.Response.StatusCode = $status
  $ctx.Response.ContentType = if ($types[$ext]) { $types[$ext] } else { 'application/octet-stream' }
  $ctx.Response.Headers.Add('Cache-Control', 'no-cache')
  $ctx.Response.ContentLength64 = $bytes.Length
  if ($ctx.Request.HttpMethod -ne 'HEAD') { $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length) }
}

try {
  while ($listener.IsListening) {
    $ctx = $listener.GetContext()
    try {
      $path = [Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath).TrimStart('/')
      if ($path -eq '' -or $path.EndsWith('/')) { $path += 'index.html' }
      $file = [IO.Path]::GetFullPath((Join-Path $Root $path))

      if ($file.StartsWith($rootFull) -and (Test-Path $file -PathType Leaf)) {
        Send-File $ctx $file 200
      } else {
        $ctx.Response.StatusCode = 404
      }
    } catch {
      Write-Warning $_.Exception.Message
    } finally {
      $ctx.Response.Close()
    }
  }
} finally {
  $listener.Stop()
}
