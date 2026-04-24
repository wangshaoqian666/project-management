@echo off
chcp 65001 >nul
set "BASE_DIR=%~dp0"

for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr /c:"IPv4"') do (
    set "LOCAL_IP=%%a"
    goto :found
)
:found
set "LOCAL_IP=%LOCAL_IP: =%"

echo =======================================================
echo          项目工程管理系统 (PMS) 一键启动脚本
echo =======================================================
echo.
echo [信息] 启动目录: %BASE_DIR%
echo.

echo [1/4] 正在启动后端服务 (Port: 5000)...
start "PMS Backend" cmd /k "cd /d ""%BASE_DIR%backend"" && python run.py"

echo [2/4] 正在启动前端服务 (Port: 5173)...
start "PMS Frontend" cmd /k "cd /d ""%BASE_DIR%frontend"" && npm run dev -- --port 5173"

echo [3/4] 等待服务初始化...
timeout /t 5 >nul

echo.
echo [4/4] 正在打开本地浏览器...
start http://localhost:5173

echo.
echo =======================================================
echo                系统已启动
echo.
echo 本地访问: http://localhost:5173
echo 局域网访问: http://%LOCAL_IP%:5173
echo.
echo 后端窗口: PMS Backend
echo 前端窗口: PMS Frontend
echo.
echo 局域网内的其他设备可通过上述 IP 地址访问本系统。
echo 请勿关闭这两个黑色窗口，否则系统将停止运行。
echo 如需停止，请直接关闭这两个窗口。
echo =======================================================
pause
