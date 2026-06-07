# Fix visual-editor.js encoding issues
$c = Get-Content "e:\baigiang\public\visual-editor.js" -Raw -Encoding UTF8

# Fix Vietnamese text that's corrupted
$c = $c -replace 'slide du tiên', 'slide đầu tiên'
$c = $c -replace 'slide dầu tiên', 'slide đầu tiên'
$c = $c -replace 'Thêm trang dưới', 'Thêm trang dưới'
$c = $c -replace 'Thêm slide dưới', 'Thêm slide dưới'
$c = $c -replace 'Đóng \(về lại vị trí cũ\)', 'Đóng (về lại vị trí cũ)'
$c = $c -replace 'Đóng \(về lại để Xem Trước\)', 'Đóng (về lại để Xem Trước)'
$c = $c -replace 'Chấm điểm', 'Chấm điểm'
$c = $c -replace 'Công thức Toán/Lý/Hóa', 'Công thức Toán/Lý/Hóa'
$c = $c -replace 'Chèn icon/ký hiệu', 'Chèn icon/ký hiệu'
$c = $c -replace 'Text \+ Media phải', 'Text + Media phải'
$c = $c -replace 'Media trái \+ Text', 'Media trái + Text'
$c = $c -replace 'Media trên \+ Text', 'Media trên + Text'
$c = $c -replace 'Text \+ Media dưới', 'Text + Media dưới'
$c = $c -replace 'Xóa hình', 'Xóa hình'
$c = $c -replace 'Chèn công thức', 'Chèn công thức'
$c = $c -replace 'Đường thẳng', 'Đường thẳng'
$c = $c -replace 'Hình chữ nhật', 'Hình chữ nhật'

# Fix emoji characters showing as ?
$c = $c -replace '>\?</button>', '>✕</button>'
$c = $c -replace '>\?</span>', '>✕</span>'

Set-Content -Path "e:\baigiang\public\visual-editor.js" -Value $c -Encoding UTF8 -NoNewline
Write-Host "Fixed visual-editor.js"
