$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$assetRoot = Join-Path (Split-Path -Parent $PSScriptRoot) 'assets'
function Write-BrandAsset([string]$Name, [bool]$Transparent, [bool]$Monochrome, [bool]$Splash) {
    $bitmap = New-Object System.Drawing.Bitmap 1024,1024
    $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
    $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $graphics.Clear([System.Drawing.Color]::Transparent)
    if (-not $Transparent) { $graphics.Clear([System.Drawing.ColorTranslator]::FromHtml('#BC332B')) }
    $ink = if ($Splash) { '#BC332B' } else { '#FFF8F1' }
    $brush = New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml($ink))
    $pen = New-Object System.Drawing.Pen ($brush.Color),38
    $pen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
    $pen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
    $graphics.DrawLine($pen,214,390,362,390)
    $graphics.DrawLine($pen,170,490,300,490)
    $graphics.DrawLine($pen,210,590,314,590)
    $points = [System.Drawing.Point[]]@(
        (New-Object System.Drawing.Point 574,218), (New-Object System.Drawing.Point 364,548),
        (New-Object System.Drawing.Point 519,548), (New-Object System.Drawing.Point 449,806),
        (New-Object System.Drawing.Point 727,417), (New-Object System.Drawing.Point 561,417),
        (New-Object System.Drawing.Point 645,218)
    )
    $graphics.FillPolygon($brush,$points)
    $accent = New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml($(if ($Monochrome) { $ink } else { '#E9AC45' })))
    $graphics.FillEllipse($accent,721,670,70,70)
    $bitmap.Save((Join-Path $assetRoot $Name),[System.Drawing.Imaging.ImageFormat]::Png)
    $accent.Dispose(); $pen.Dispose(); $brush.Dispose(); $graphics.Dispose(); $bitmap.Dispose()
}
Write-BrandAsset 'icon.png' $false $false $false
Write-BrandAsset 'android-icon-foreground.png' $true $false $false
Write-BrandAsset 'android-icon-monochrome.png' $true $true $false
Write-BrandAsset 'splash-icon.png' $true $false $true
Write-BrandAsset 'favicon.png' $false $false $false
Write-Host 'URKUFlash: iconos vectoriales rasterizados en assets/.'
