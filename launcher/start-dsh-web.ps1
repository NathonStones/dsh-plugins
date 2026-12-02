#requires -Version 5.1
<#
.SYNOPSIS
    启动 DSH 的 Web 宿主（后端服务），可选三种监听形态。

.DESCRIPTION
    宿主负责执行任务、调用工具、读写工作区、保存会话；
    手机 / 平板 / 其他电脑只是浏览器，连上来用。关闭这个窗口 = 停止服务。

    三种监听形态：
      serve      回环监听 + `tailscale serve` 转发成 HTTPS（推荐）
      lan        直接绑当前内网 IP（同一 Wi-Fi 可用，明文 HTTP）
      tailscale  直接绑 Tailscale 的 100.x 地址（同一 tailnet 内可用，链路本身加密）

    这是分享包里的**可选**便利脚本，逻辑取自作者本机那份，去掉了写死的安装路径、
    tailnet 域名和工作区。你已有自己的启动方式就直接用你的。

.EXAMPLE
    .\start-dsh-web.ps1 -Mode serve -TailnetUrl https://<你的主机>.<你的tailnet>.ts.net/ -Workspace D:\work\my-project

.EXAMPLE
    .\start-dsh-web.ps1 -Mode lan -Workspace E:\work -Port 3081 -DryRun   # 只解析不启动
#>
[CmdletBinding()]
param(
    [ValidateSet('serve', 'lan', 'tailscale')]
    [string]$Mode = 'serve',
    [string]$TailnetUrl = '',
    [int]$Port = 3080,
    [string]$Workspace = (Get-Location).Path,
    [string]$DshCmd = '',
    [string[]]$TrustedHost = @(),
    [switch]$NoBrowser,
    [switch]$Force,
    [switch]$DryRun
)

$ErrorActionPreference = 'Stop'

function Write-Title($t) { Write-Host ''; Write-Host "== $t" -ForegroundColor Cyan }
function Write-Step($t)  { Write-Host "   $t" }
function Write-Note($t)  { Write-Host "   $t" -ForegroundColor Yellow }
function Write-Err($t)   { Write-Host "   $t" -ForegroundColor Red }

# ── 找到 dsh 启动器 ───────────────────────────────────────────────────────────
function Resolve-DshLauncher {
    param([string]$Explicit)
    if ($Explicit) {
        if (Test-Path -LiteralPath $Explicit) { return $Explicit }
        throw "指定的 -DshCmd 不存在：$Explicit"
    }
    $cmd = Get-Command dsh -ErrorAction SilentlyContinue
    if ($null -ne $cmd) { return $cmd.Source }
    $candidates = @(
        (Join-Path $env:LOCALAPPDATA 'Programs\DeepSeek Harness\resources\runtime\cli\bin\dsh.cmd'),
        'C:\Program Files\DeepSeek Harness\resources\runtime\cli\bin\dsh.cmd',
        'D:\DeepSeek Harness\resources\runtime\cli\bin\dsh.cmd'
    )
    foreach ($c in $candidates) { if (Test-Path -LiteralPath $c) { return $c } }
    throw '找不到 dsh 启动器。用 -DshCmd 指向安装目录里的 resources\runtime\cli\bin\dsh.cmd。'
}

function Get-LanAddress {
    $routes = Get-NetRoute -DestinationPrefix '0.0.0.0/0' -ErrorAction SilentlyContinue |
        Where-Object { $_.NextHop -ne '0.0.0.0' } | Sort-Object RouteMetric, InterfaceMetric
    foreach ($r in $routes) {
        $adapter = Get-NetAdapter -InterfaceIndex $r.InterfaceIndex -ErrorAction SilentlyContinue
        if ($null -ne $adapter -and $adapter.InterfaceAlias -like '*Tailscale*') { continue }
        $addr = Get-NetIPAddress -AddressFamily IPv4 -InterfaceIndex $r.InterfaceIndex -ErrorAction SilentlyContinue |
            Where-Object { $_.IPAddress -notlike '169.254.*' } | Select-Object -First 1
        if ($null -ne $addr) { return $addr.IPAddress }
    }
    $addr = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
        Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' -and $_.InterfaceAlias -notlike '*Tailscale*' } |
        Select-Object -First 1
    if ($null -eq $addr) { return $null }
    return $addr.IPAddress
}

function Get-TailscaleAddress {
    $addr = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
        Where-Object { $_.InterfaceAlias -like '*Tailscale*' } | Select-Object -First 1
    if ($null -eq $addr) { return $null }
    return $addr.IPAddress
}

function Test-PortBusy([int]$port) {
    $conn = Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($null -eq $conn) { return $null }
    try { $p = Get-Process -Id $conn.OwningProcess -ErrorAction Stop; return "$($p.ProcessName) (PID $($p.Id))" }
    catch { return '未知进程' }
}

function Test-DesktopHostRunning {
    # 桌面版和本脚本都叫 "DeepSeek Harness.exe"，区别在入口：
    # 桌面版是 Electron 各子进程，本脚本走 dsh-desktop-host\lib\cli.js。
    $all = @()
    try { $all = @(Get-CimInstance Win32_Process -Filter "Name = 'DeepSeek Harness.exe'" -ErrorAction Stop) } catch { }
    if ($all.Count -gt 0) {
        foreach ($p in $all) {
            if ([string]$p.CommandLine -match 'dsh-desktop-host[\\/]lib[\\/]cli\.js') { continue }
            return $true
        }
        return $false
    }
    return (@(Get-Process -Name 'DeepSeek Harness' -ErrorAction SilentlyContinue).Count -gt 0)
}

Write-Title 'DSH Web 宿主'

$dsh = Resolve-DshLauncher $DshCmd
Write-Step "启动器   $dsh"

if (-not (Test-Path -LiteralPath $Workspace)) { throw "工作区不存在：$Workspace" }

$busy = Test-PortBusy $Port
if ($null -ne $busy) {
    Write-Note "端口 $Port 已经被占用：$busy"
    Write-Step '如果那是上一次启动的 DSH，直接回去用那个窗口；否则换一个端口：-Port 3081'
    throw '端口被占用，未启动。'
}

if (-not $Force -and (Test-DesktopHostRunning)) {
    Write-Note '检测到桌面版 DSH 正在运行。'
    Write-Step '桌面版和这个服务共用同一份 DSH_HOME（会话、凭据、工作区注册表），同时开会争用会话日志。'
    Write-Step '请先从系统托盘完全退出桌面版；确实要同时开，加 -Force 再运行一次。'
    throw '未启动：桌面版仍在运行。'
}

$publicUrl = ''
$trusted = @($TrustedHost | Where-Object { $_ })
switch ($Mode) {
    'serve' {
        $ip = '127.0.0.1'
        if (-not $TailnetUrl) { throw 'serve 模式需要 -TailnetUrl https://<你的主机>.ts.net/（tailscale serve 的 HTTPS 入口）。' }
        $publicUrl = $TailnetUrl
        if (-not $publicUrl.EndsWith('/')) { $publicUrl += '/' }
        $urlHost = ([Uri]$publicUrl).Host
        if ($trusted -notcontains $urlHost) { $trusted += $urlHost }
    }
    'lan' {
        $ip = Get-LanAddress
        if (-not $ip) { throw '找不到可用的局域网地址，请检查网卡是否连上网络。' }
    }
    'tailscale' {
        $ip = Get-TailscaleAddress
        if (-not $ip) { throw '找不到 Tailscale 地址：Tailscale 未运行或未登录。' }
    }
}

$dshArgs = @('web', '--host', $ip, '--port', "$Port")
if ($NoBrowser) { $dshArgs += '--no-open' }
if ($publicUrl) { $dshArgs += @('--public-url', $publicUrl) }
foreach ($h in $trusted) { $dshArgs += @('--trusted-host', $h) }

Write-Step "工作区   $Workspace"
Write-Step "监听     $ip`:$Port  ($Mode)"

if ($Mode -eq 'serve') {
    Write-Step "对外地址 $publicUrl"
    Write-Note '该地址由 tailscale serve 转发到回环端口；浏览器打不开说明 serve 没在跑：'
    Write-Note "  tailscale serve --bg http://127.0.0.1:$Port"
}
elseif ($Mode -eq 'lan') {
    Write-Step "内网访问 http://$ip`:$Port/"
    Write-Note '非回环监听是明文 HTTP，只在可信网络里开；Windows 防火墙需放行该端口。'
}
else {
    Write-Step "Tailscale 访问 http://$ip`:$Port/（设备需在同一 tailnet）"
    Write-Note '非回环监听是明文 HTTP（链路本身由 Tailscale 加密）。'
}

if ($DryRun) {
    Write-Title 'DryRun：只解析，不启动'
    Write-Step "命令  `"$dsh`" $($dshArgs -join ' ')"
    Write-Host '   参数解析正常。' -ForegroundColor Green
    exit 0
}

Write-Title '启动中'
Write-Step '关闭本窗口即停止服务。'
Push-Location $Workspace
try { & $dsh @dshArgs } finally { Pop-Location }
