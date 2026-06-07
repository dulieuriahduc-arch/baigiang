# Fix Vietnamese text in visual-editor.js
$c = Get-Content "e:\baigiang\public\visual-editor.js" -Raw -Encoding UTF8

# Fix Vietnamese text errors
$c = $c -replace 'dầy dủ', 'đầy đủ'
$c = $c -replace 'làm đáp án tạo khuyếtừ', 'Tạo ô khuyết'
$c = $c -replace 'Xóa đáp án tạo khuyếtừ', 'Xóa ô khuyết'
$c = $c -replace 'thủ dô', 'thủ đô'
$c = $c -replace 'chuỗi đáp án lưu', 'Chuỗi đáp án'
$c = $c -replace 'Bạn xem khuyết', 'Xem trước'
$c = $c -replace 'cố chữ', 'Cỡ chữ'
$c = $c -replace '>cố<', '>Cỡ<'
$c = $c -replace 'Can trái', 'Căn trái'
$c = $c -replace 'Can giữa', 'Căn giữa'
$c = $c -replace 'Can phải', 'Căn phải'
$c = $c -replace 'In dm', 'In đậm'
$c = $c -replace 'sẽa hình học', 'sửa hình học'
$c = $c -replace 'sẽa công thức', 'sửa công thức'

Set-Content -Path "e:\baigiang\public\visual-editor.js" -Value $c -Encoding UTF8 -NoNewline
Write-Host "Fixed Vietnamese text"
