# Genera la voz de Tomás con la voz de Windows «Microsoft Pablo» (es-ES) y la deja en voces/.
# Uso, desde la raíz del repo:  powershell -NoProfile -ExecutionPolicy Bypass -File herramientas\voz_tomas.ps1
# Lee herramientas/tts/tomas.json (node herramientas/guion_tts.mjs), escribe un WAV por toma en herramientas/tts/wav/
# y al final llama a node herramientas/comprimir_voces.mjs, que los pasa a 8 kHz (la radio corta en 3 kHz) a voces/
# y escribe voces/indice.json. Solo usa la síntesis de voz de Windows; no toca nada del sistema.
$ErrorActionPreference = 'Stop'
$raiz = Split-Path -Parent $PSScriptRoot
Set-Location $raiz

node herramientas/guion_tts.mjs
$tomas = Get-Content -Raw -Encoding UTF8 herramientas/tts/tomas.json | ConvertFrom-Json
$salida = Join-Path $raiz 'herramientas/tts/wav'
New-Item -ItemType Directory -Force $salida | Out-Null

Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
function Esperar($op, [Type]$tipo) { $t = $asTask.MakeGenericMethod($tipo).Invoke($null, @($op)); $t.Wait(-1) | Out-Null; $t.Result }
[Windows.Media.SpeechSynthesis.SpeechSynthesizer, Windows.Media.SpeechSynthesis, ContentType = WindowsRuntime] | Out-Null
[Windows.Storage.Streams.DataReader, Windows.Storage.Streams, ContentType = WindowsRuntime] | Out-Null

$voces = [Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices
function Voz($patron) { $voces | Where-Object { $_.DisplayName -match $patron -and $_.Language -eq 'es-ES' } | Select-Object -First 1 }
$pablo = Voz 'Pablo'
if (-not $pablo) { throw 'No encuentro la voz Microsoft Pablo (es-ES). Instálala en Configuración > Hora e idioma > Voz.' }
$laura = Voz 'Laura'; if (-not $laura) { $laura = Voz 'Helena' }; if (-not $laura) { $laura = $pablo }

# Tomás: 58 años, grave y despacio. Los camioneros: el mismo motor, más agudo y deprisa (no confundirlos con él).
$perfiles = @{
  tomas     = @{ voz = $pablo; tono = '-14%'; ritmo = '-12%' }
  camionero = @{ voz = $pablo; tono = '+10%'; ritmo = '+12%' }
  central   = @{ voz = $laura; tono = '-4%';  ritmo = '+5%' }
}

$s = New-Object Windows.Media.SpeechSynthesis.SpeechSynthesizer
$n = 0
foreach ($t in $tomas) {
  $p = $perfiles[$t.voz]
  $s.Voice = $p.voz
  $texto = [System.Security.SecurityElement]::Escape($t.texto) -replace '\[\[(\d+)\]\]', '<break time="$1ms"/>'
  $ssml = "<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='es-ES'><prosody pitch='$($p.tono)' rate='$($p.ritmo)'>$texto</prosody></speak>"
  $flujo = Esperar ($s.SynthesizeSsmlToStreamAsync($ssml)) ([Windows.Media.SpeechSynthesis.SpeechSynthesisStream])
  $lector = New-Object Windows.Storage.Streams.DataReader($flujo.GetInputStreamAt(0))
  $largo = [uint32]$flujo.Size
  Esperar ($lector.LoadAsync($largo)) ([uint32]) | Out-Null
  $bytes = New-Object byte[] $largo
  $lector.ReadBytes($bytes)
  [IO.File]::WriteAllBytes((Join-Path $salida "$($t.clave).wav"), $bytes)
  $lector.Dispose(); $flujo.Dispose()
  $n++
  if ($n % 20 -eq 0) { Write-Host "$n de $($tomas.Count)" }
}
Write-Host "$n tomas generadas con $($pablo.DisplayName)"
node herramientas/comprimir_voces.mjs
