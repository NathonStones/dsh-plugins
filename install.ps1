<#
  dsh-plugins 一键安装

  做三件事：
    1. 把选中的插件目录复制到 local-plugins\
    2. 在 profile 的 package.json 里补 dependencies 与 dsh.profile.bundles
       （改前自动备份，已经是目标状态的条目跳过不动）
    3. 跑一次 dsh plugin --profile <profile> install 让包生效

  不会覆盖已有的其它插件条目。装完需要重启 dsh web。

  .\install.ps1                        # 四个全装
  .\install.ps1 -Only dsh-files        # 只装指定的，逗号分隔
  .\install.ps1 -DryRun                # 只看会改什么，不写盘
  .\install.ps1 -Uninstall             # 撤销本脚本装进去的条目
  .\install.ps1 -Profile default       # 换 profile
#>
[CmdletBinding()]
param(
    [string]$Profile = 'web',
    [string]$PluginRoot = '',
    [string[]]$Only,
    [switch]$IncludeAuth,
    [switch]$Uninstall,
    [switch]$DryRun
)

$ErrorActionPreference = 'Stop'

# dir = 仓库里的目录名，pkg = package.json 里的包名，see = 装完去哪验证
$Catalog = @(
    @{ dir = 'dsh-files';           pkg = '@local/dsh-files';           see = '输入框敲 / 看有没有「服务端文件」；预览 md 时看有没有下载和编辑图标' }
    @{ dir = 'dsh-persistent-auth'; pkg = '@local/dsh-persistent-auth'; see = '浏览器开 https://<你的域名>/persistent-auth 拿到常驻链接' }
    @{ dir = 'dsh-agent-office';    pkg = '@local/dsh-agent-office';    see = '会话区多出「实时办公室」标签，输入框下方多一条状态条' }
    @{ dir = 'dsh-skill-manager';   pkg = '@local/dsh-skill-manager';   see = '设置页里多出技能管理面板' }
)

if ($IncludeAuth) {
    Write-Host '  -IncludeAuth 已不需要：现在默认四个全装。要用 -Only 挑。' -ForegroundColor Yellow
}

# 选定要装哪些
$list = if ($Only) {
    $pick = @()
    foreach ($o in $Only) {
        $hit = $Catalog | Where-Object { $_.dir -eq $o }
        if (-not $hit) { throw "-Only 里没有这个插件名：$o`n可选：$(($Catalog | ForEach-Object { $_.dir }) -join ', ')" }
        $pick += $hit
    }
    $pick
} else { $Catalog }

if (-not $PluginRoot) { $PluginRoot = "$env:USERPROFILE\.dsh\local-plugins" }
$pack = $PSScriptRoot

$profileDir = "$env:USERPROFILE\.dsh\profiles\$Profile"
$pkgPath = Join-Path $profileDir 'package.json'

Write-Host ''
Write-Host 'dsh-plugins 安装' -ForegroundColor Cyan
Write-Host "  插件目录     $PluginRoot"
Write-Host "  目标 profile $Profile  ($profileDir)"
Write-Host "  本次涉及" -NoNewline; Write-Host " $($list.Count) 个插件"
foreach ($p in $list) { Write-Host "    - $($p.dir)" }

if (-not (Test-Path $pkgPath)) {
    Write-Host "  找不到 profile 的 package.json：$pkgPath" -ForegroundColor Yellow
    Write-Host '  先用这个 profile 起过一次 dsh，再来装。' -ForegroundColor Yellow
    throw '未找到 profile。'
}

# ── 1. 复制插件 ────────────────────────────────────────────────────────────────
foreach ($p in $list) {
    $src = Join-Path $pack "plugins\$($p.dir)"
    if (-not (Test-Path $src)) { throw "包里缺目录：$src" }
    if ($Uninstall) { continue }
    $dst = Join-Path $PluginRoot $p.dir
    Write-Host "  复制 $($p.dir)"
    if ($DryRun) { continue }
    New-Item -ItemType Directory -Force -Path $PluginRoot | Out-Null
    if (Test-Path $dst) { Remove-Item -LiteralPath $dst -Recurse -Force }
    Copy-Item -LiteralPath $src -Destination $dst -Recurse -Force
}

# ── 2. 改 package.json ─────────────────────────────────────────────────────────
$json = Get-Content $pkgPath -Raw -Encoding UTF8
$doc = $json | ConvertFrom-Json
if (-not $doc.dependencies)       { $doc | Add-Member -NotePropertyName dependencies -NotePropertyValue ([pscustomobject]@{}) -Force }
if (-not $doc.dsh)                { $doc | Add-Member -NotePropertyName dsh -NotePropertyValue ([pscustomobject]@{}) -Force }
if (-not $doc.dsh.profile)        { $doc.dsh | Add-Member -NotePropertyName profile -NotePropertyValue ([pscustomobject]@{}) -Force }
if (-not $doc.dsh.profile.bundles){ $doc.dsh | Add-Member -NotePropertyName profile -NotePropertyValue ([pscustomobject]@{}) -Force; $doc.dsh.profile | Add-Member -NotePropertyName bundles -NotePropertyValue @() -Force }
$bundles = @($doc.dsh.profile.bundles)
$changed = @()

foreach ($p in $list) {
    $link = (Join-Path $PluginRoot $p.dir) -replace '\\', '/'
    if ($Uninstall) {
        if ($doc.dependencies.PSObject.Properties.Name -contains $p.pkg) {
            $doc.dependencies.PSObject.Properties.Remove($p.pkg); $changed += "移除依赖 $($p.pkg)" }
        if ($bundles -contains $p.pkg) {
            $bundles = @($bundles | Where-Object { $_ -ne $p.pkg }); $changed += "移除 bundles $($p.pkg)" }
    }
    else {
        $cur = if ($doc.dependencies.PSObject.Properties.Name -contains $p.pkg) { "$($doc.dependencies.$($p.pkg))" } else { $null }
        if ($cur -ne "file:$link") {
            $doc.dependencies | Add-Member -NotePropertyName $p.pkg -NotePropertyValue "file:$link" -Force
            $changed += "登记依赖 $($p.pkg)" }
        if (-not ($bundles -contains $p.pkg)) {
            $bundles += $p.pkg; $changed += "登记 bundles $($p.pkg)" }
    }
}
$doc.dsh.profile.bundles = $bundles

Write-Host ''
if ($changed.Count -eq 0) {
    Write-Host '  package.json 已是目标状态，无需改动。' -ForegroundColor Green
} else {
    foreach ($c in $changed) { Write-Host "  $c" }
    if ($DryRun) { Write-Host '  DryRun：未写文件。' -ForegroundColor Yellow }
    else {
        $bak = "$pkgPath.bak-dsh-plugins"
        Copy-Item -LiteralPath $pkgPath -Destination $bak -Force
        $out = ($doc | ConvertTo-Json -Depth 12) + [Environment]::NewLine
        $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
        [System.IO.File]::WriteAllText($pkgPath, $out, $utf8NoBom)
        Write-Host "  已写入（原文件备份为 $([IO.Path]::GetFileName($bak))）" -ForegroundColor Green
    }
}

# ── 3. 安装依赖 ────────────────────────────────────────────────────────────────
if ($Uninstall) { Write-Host "`n  完。重启 dsh 生效。`n"; return }
if ($DryRun) { Write-Host "`n  DryRun：不会执行 install。`n"; return }

$dsh = Get-Command dsh -ErrorAction SilentlyContinue
if (-not $dsh) {
    foreach ($c in @(
        "$env:LOCALAPPDATA\Programs\DeepSeek Harness\resources\runtime\cli\bin\dsh.cmd",
        'C:\Program Files\DeepSeek Harness\resources\runtime\cli\bin\dsh.cmd',
        'D:\DeepSeek Harness\resources\runtime\cli\bin\dsh.cmd')) {
        if (Test-Path $c) { $dsh = $c; break }
    }
}
if (-not $dsh) {
    Write-Host '  找不到 dsh 启动器，跳过安装步骤。' -ForegroundColor Yellow
    Write-Host "  请手动执行：dsh plugin --profile $Profile install"
} else {
    Write-Host "  执行 dsh plugin --profile $Profile install`n"
    Push-Location $profileDir
    try { & $dsh plugin --profile $Profile install } finally { Pop-Location }
}

Write-Host "`n  完。重启 dsh 生效；浏览器 Ctrl+Shift+R 强刷。" -ForegroundColor Green
Write-Host '  逐项验证：' -ForegroundColor Green
foreach ($p in $list) { Write-Host "    $($p.dir)  ——  $($p.see)" }

