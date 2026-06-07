param(
  [ValidateSet('region', 'window')]
  [string]$Mode = 'region',
  [string]$OutputPath
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

$nativeCode = @"
using System;
using System.Text;
using System.Collections.Generic;
using System.Runtime.InteropServices;

public class NativeWindowInfo {
  public IntPtr Handle { get; set; }
  public string Title { get; set; }
  public int Left { get; set; }
  public int Top { get; set; }
  public int Width { get; set; }
  public int Height { get; set; }
}

public static class NativeCaptureInterop {
  private delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

  [StructLayout(LayoutKind.Sequential)]
  private struct RECT {
    public int Left;
    public int Top;
    public int Right;
    public int Bottom;
  }

  [DllImport("user32.dll")]
  private static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);

  [DllImport("user32.dll")]
  private static extern bool IsWindowVisible(IntPtr hWnd);

  [DllImport("user32.dll")]
  private static extern bool IsIconic(IntPtr hWnd);

  [DllImport("user32.dll")]
  private static extern int GetWindowTextLength(IntPtr hWnd);

  [DllImport("user32.dll", CharSet = CharSet.Unicode)]
  private static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);

  [DllImport("user32.dll")]
  private static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);

  [DllImport("user32.dll")]
  private static extern IntPtr GetShellWindow();

  public static List<NativeWindowInfo> GetWindows() {
    var list = new List<NativeWindowInfo>();
    var shell = GetShellWindow();

    EnumWindows((hWnd, lParam) => {
      if (hWnd == shell) return true;
      if (!IsWindowVisible(hWnd) || IsIconic(hWnd)) return true;

      int len = GetWindowTextLength(hWnd);
      if (len <= 0) return true;

      var sb = new StringBuilder(len + 1);
      GetWindowText(hWnd, sb, sb.Capacity);
      string title = sb.ToString().Trim();
      if (string.IsNullOrWhiteSpace(title)) return true;

      RECT rect;
      if (!GetWindowRect(hWnd, out rect)) return true;
      int width = Math.Max(0, rect.Right - rect.Left);
      int height = Math.Max(0, rect.Bottom - rect.Top);
      if (width < 40 || height < 40) return true;

      list.Add(new NativeWindowInfo {
        Handle = hWnd,
        Title = title,
        Left = rect.Left,
        Top = rect.Top,
        Width = width,
        Height = height
      });
      return true;
    }, IntPtr.Zero);

    return list;
  }
}
"@

Add-Type -TypeDefinition $nativeCode -ReferencedAssemblies System.Windows.Forms, System.Drawing

function Write-JsonResult($success, $message, $pathValue) {
  $safeMessage = if ($null -eq $message) { '' } else { [string]$message }
  $safePathValue = if ($null -eq $pathValue) { '' } else { [string]$pathValue }
  $payload = [ordered]@{
    success = [bool]$success
    message = $safeMessage
    outputPath = $safePathValue
  }
  $payload | ConvertTo-Json -Compress
}

function Save-RectToPng {
  param(
    [System.Drawing.Rectangle]$Rect,
    [string]$Path
  )

  if ($Rect.Width -lt 2 -or $Rect.Height -lt 2) {
    throw 'Capture area is too small.'
  }

  $bmp = New-Object System.Drawing.Bitmap($Rect.Width, $Rect.Height)
  $gfx = [System.Drawing.Graphics]::FromImage($bmp)
  try {
    $gfx.CopyFromScreen($Rect.Left, $Rect.Top, 0, 0, $Rect.Size)
    $bmp.Save($Path, [System.Drawing.Imaging.ImageFormat]::Png)
  }
  finally {
    $gfx.Dispose()
    $bmp.Dispose()
  }
}

function Select-DesktopRegion {
  param([string]$Path)

  $virtual = [System.Windows.Forms.SystemInformation]::VirtualScreen
  $selectionRect = [System.Drawing.Rectangle]::Empty
  $startPoint = [System.Drawing.Point]::Empty
  $dragging = $false
  $saved = $false

  $form = New-Object System.Windows.Forms.Form
  $form.FormBorderStyle = 'None'
  $form.StartPosition = 'Manual'
  $form.Bounds = $virtual
  $form.TopMost = $true
  $form.ShowInTaskbar = $false
  $form.BackColor = [System.Drawing.Color]::Black
  $form.Opacity = 0.20
  $form.Cursor = [System.Windows.Forms.Cursors]::Cross
  $form.KeyPreview = $true
  $form.Text = 'Select capture region'

  $form.Add_Paint({
    param($sender, $e)
    if ($selectionRect.Width -gt 0 -and $selectionRect.Height -gt 0) {
      $brush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(70, 59, 130, 246))
      $pen = New-Object System.Drawing.Pen([System.Drawing.Color]::White, 2)
      $pen.DashStyle = [System.Drawing.Drawing2D.DashStyle]::Dash
      try {
        $e.Graphics.FillRectangle($brush, $selectionRect)
        $e.Graphics.DrawRectangle($pen, $selectionRect)
      } finally {
        $brush.Dispose()
        $pen.Dispose()
      }
    }
  })

  $form.Add_KeyDown({
    param($sender, $e)
    if ($e.KeyCode -eq [System.Windows.Forms.Keys]::Escape) {
      $sender.DialogResult = [System.Windows.Forms.DialogResult]::Cancel
      $sender.Close()
    }
  })

  $form.Add_MouseDown({
    param($sender, $e)
    if ($e.Button -ne [System.Windows.Forms.MouseButtons]::Left) { return }
    $dragging = $true
    $startPoint = $e.Location
    $selectionRect = New-Object System.Drawing.Rectangle($e.X, $e.Y, 0, 0)
    $sender.Invalidate()
  })

  $form.Add_MouseMove({
    param($sender, $e)
    if (-not $dragging) { return }
    $left = [Math]::Min($startPoint.X, $e.X)
    $top = [Math]::Min($startPoint.Y, $e.Y)
    $width = [Math]::Abs($e.X - $startPoint.X)
    $height = [Math]::Abs($e.Y - $startPoint.Y)
    $selectionRect = New-Object System.Drawing.Rectangle($left, $top, $width, $height)
    $sender.Invalidate()
  })

  $form.Add_MouseUp({
    param($sender, $e)
    if (-not $dragging) { return }
    $dragging = $false
    if ($selectionRect.Width -lt 12 -or $selectionRect.Height -lt 12) {
      $selectionRect = [System.Drawing.Rectangle]::Empty
      $sender.Invalidate()
      return
    }
    $absoluteRect = New-Object System.Drawing.Rectangle($virtual.Left + $selectionRect.Left, $virtual.Top + $selectionRect.Top, $selectionRect.Width, $selectionRect.Height)
    Save-RectToPng -Rect $absoluteRect -Path $Path
    $saved = $true
    $sender.DialogResult = [System.Windows.Forms.DialogResult]::OK
    $sender.Close()
  })

  $null = $form.ShowDialog()
  $form.Dispose()

  if (-not $saved) {
    throw 'Region capture was cancelled.'
  }
}

function Select-WindowCapture {
  param([string]$Path)

  $windows = [NativeCaptureInterop]::GetWindows() | Sort-Object Title
  if (-not $windows -or $windows.Count -eq 0) {
    throw 'No open application windows were found.'
  }

  $form = New-Object System.Windows.Forms.Form
  $form.Text = 'Select window to capture'
  $form.StartPosition = 'CenterScreen'
  $form.Size = New-Object System.Drawing.Size(680, 520)
  $form.TopMost = $true
  $form.FormBorderStyle = 'FixedDialog'
  $form.MaximizeBox = $false
  $form.MinimizeBox = $false

  $hint = New-Object System.Windows.Forms.Label
  $hint.Text = 'Select an open application window, then click Capture.'
  $hint.AutoSize = $true
  $hint.Location = New-Object System.Drawing.Point(12, 12)
  $form.Controls.Add($hint)

  $list = New-Object System.Windows.Forms.ListBox
  $list.Location = New-Object System.Drawing.Point(12, 40)
  $list.Size = New-Object System.Drawing.Size(640, 380)
  $list.DisplayMember = 'Title'
  foreach ($item in $windows) { [void]$list.Items.Add($item) }
  if ($list.Items.Count -gt 0) { $list.SelectedIndex = 0 }
  $form.Controls.Add($list)

  $btnCapture = New-Object System.Windows.Forms.Button
  $btnCapture.Text = 'Capture'
  $btnCapture.Location = New-Object System.Drawing.Point(470, 435)
  $btnCapture.Size = New-Object System.Drawing.Size(88, 32)
  $btnCapture.DialogResult = [System.Windows.Forms.DialogResult]::OK
  $form.Controls.Add($btnCapture)
  $form.AcceptButton = $btnCapture

  $btnCancel = New-Object System.Windows.Forms.Button
  $btnCancel.Text = 'Cancel'
  $btnCancel.Location = New-Object System.Drawing.Point(564, 435)
  $btnCancel.Size = New-Object System.Drawing.Size(88, 32)
  $btnCancel.DialogResult = [System.Windows.Forms.DialogResult]::Cancel
  $form.Controls.Add($btnCancel)
  $form.CancelButton = $btnCancel

  $list.Add_DoubleClick({
    if ($list.SelectedItem) {
      $form.DialogResult = [System.Windows.Forms.DialogResult]::OK
      $form.Close()
    }
  })

  $result = $form.ShowDialog()
  if ($result -ne [System.Windows.Forms.DialogResult]::OK -or -not $list.SelectedItem) {
    $form.Dispose()
    throw 'Window capture was cancelled.'
  }

  $selected = $list.SelectedItem
  $rect = New-Object System.Drawing.Rectangle([int]$selected.Left, [int]$selected.Top, [int]$selected.Width, [int]$selected.Height)
  $form.Dispose()
  Save-RectToPng -Rect $rect -Path $Path
}

try {
  if (-not $OutputPath) {
    throw 'Missing OutputPath.'
  }

  $dir = Split-Path -Path $OutputPath -Parent
  if ($dir -and -not (Test-Path -LiteralPath $dir)) {
    New-Item -ItemType Directory -Path $dir -Force | Out-Null
  }

  if ($Mode -eq 'window') {
    Select-WindowCapture -Path $OutputPath
  } else {
    Select-DesktopRegion -Path $OutputPath
  }

  Write-Output (Write-JsonResult $true '' $OutputPath)
  exit 0
}
catch {
  Write-Output (Write-JsonResult $false $_.Exception.Message '')
  exit 1
}