$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$destination = Join-Path $PSScriptRoot 'codex-account-switcher-0.21.0-review.vsix'
$archive = [System.IO.Compression.ZipFile]::Open($destination, [System.IO.Compression.ZipArchiveMode]::Create)
try {
  $manifest = @'
<?xml version="1.0" encoding="utf-8"?>
<PackageManifest Version="2.0.0" xmlns="http://schemas.microsoft.com/developer/vsx-schema/2011">
  <Metadata><Identity Language="en-US" Id="codex-account-switcher" Version="0.21.0" Publisher="beeoinfo" /><DisplayName>Codex Account Switcher</DisplayName><Description xml:space="preserve">Switch between locally saved Codex accounts.</Description><Categories>Other</Categories><Icon>extension/codex-account-switcher.png</Icon></Metadata>
  <Installation><InstallationTarget Id="Microsoft.VisualStudio.Code" /></Installation><Dependencies />
  <Assets><Asset Type="Microsoft.VisualStudio.Code.Manifest" Path="extension/package.json" Addressable="true" /><Asset Type="Microsoft.VisualStudio.Services.Icons.Default" Path="extension/codex-account-switcher.png" Addressable="true" /></Assets>
</PackageManifest>
'@
  $types = @'
<?xml version="1.0" encoding="utf-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="json" ContentType="application/json" /><Default Extension="js" ContentType="application/javascript" /><Default Extension="html" ContentType="text/html" /><Default Extension="md" ContentType="text/markdown" /><Default Extension="png" ContentType="image/png" /><Default Extension="svg" ContentType="image/svg+xml" /><Default Extension="ttf" ContentType="font/ttf" /><Default Extension="vsixmanifest" ContentType="text/xml" /></Types>
'@
  foreach ($entry in @(@('[Content_Types].xml', $types), @('extension.vsixmanifest', $manifest))) {
    $writer = [System.IO.StreamWriter]::new($archive.CreateEntry($entry[0]).Open(), [System.Text.UTF8Encoding]::new($false))
    try { $writer.Write($entry[1]) } finally { $writer.Dispose() }
  }
  foreach ($filename in @('package.json', 'README.md', 'CHANGELOG.md', 'LICENSE', 'PRIVACY.md', 'SECURITY.md', 'src/extension.js', 'src/auth.js', 'src/quota.js', 'codex-account-switcher.png', 'codex-icon.ttf')) {
    [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, (Join-Path $PSScriptRoot $filename), "extension/$filename") | Out-Null
  }
} finally { $archive.Dispose() }
