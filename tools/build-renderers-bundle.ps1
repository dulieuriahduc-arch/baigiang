# Script tạo bundle cho slide-renderers
# Chạy: powershell -File tools/build-renderers-bundle.ps1

$baseDir = "e:\baigiang\modules\slide-renderers"
$outputFile = "$baseDir\slide-renderers.bundle.js"

# Danh sách files theo thứ tự load
$files = @(
    "utils.js",
    "styles.js",
    "index.js",
    "choice.js",
    "multiple.js",
    "boolean.js",
    "fill.js",
    "fillkeotha.js",
    "sort.js",
    "sapxepcau.js",
    "ghepnoi.js",
    "ghephinh.js",
    "essay.js",
    "upload.js",
    "quantam.js",
    "binhchonsao.js",
    "info.js",
    "master.js",
    "mastermedia.js",
    "mindmap.js",
    "peergrade.js",
    "fallback.js"
)

$header = @"
/**
 * SLIDE RENDERERS BUNDLE
 * Auto-generated: $(Get-Date -Format "yyyy-MM-dd HH:mm")
 * 
 * Bundle này gộp tất cả renderer modules thành 1 file duy nhất
 * để giảm số HTTP requests từ 22 xuống còn 1
 * 
 * Files included: $($files.Count)
 */

"@

$content = $header

foreach ($file in $files) {
    $path = Join-Path $baseDir $file
    if (Test-Path $path) {
        $content += "// ========== $file ==========`n"
        $content += (Get-Content $path -Raw -Encoding UTF8)
        $content += "`n`n"
        Write-Host "  Added: $file"
    } else {
        Write-Host "  MISSING: $file" -ForegroundColor Yellow
    }
}

Set-Content -Path $outputFile -Value $content -Encoding UTF8
$size = [math]::Round((Get-Item $outputFile).Length / 1024, 2)
Write-Host ""
Write-Host "Bundle created: $outputFile" -ForegroundColor Green
Write-Host "Size: $size KB"
