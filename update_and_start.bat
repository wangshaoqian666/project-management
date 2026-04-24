@echo off
chcp 65001 >nul
set "BASE_DIR=%~dp0"

echo =======================================================
echo       项目工程管理系统 (PMS) 更新启动脚本
echo =======================================================
echo.

echo [1/6] 正在关闭现有服务...
taskkill /F /IM python.exe >nul 2>&1
taskkill /F /IM node.exe >nul 2>&1
echo 已关闭现有服务。

echo [2/6] 正在更新后端依赖...
cd /d "%BASE_DIR%backend"
pip install -r requirements.txt >nul 2>&1
echo 后端依赖更新完成。

echo [3/6] 正在更新前端依赖...
cd /d "%BASE_DIR%frontend"
call npm install >nul 2>&1
echo 前端依赖更新完成。

echo [4/6] 正在获取本机IP地址...
for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr /c:"IPv4"') do (
    set "LOCAL_IP=%%a"
    goto :found
)
:found
set "LOCAL_IP=%LOCAL_IP: =%"

echo [5/6] 正在启动后端服务 (Port: 5000)...
start "PMS Backend" cmd /k "cd /d ""%BASE_DIR%backend"" && python run.py"

echo [6/6] 正在启动前端服务 (Port: 5173)...
start "PMS Frontend" cmd /k "cd /d ""%BASE_DIR%frontend"" && npm run dev -- --port 5173"

echo.
echo =======================================================
echo                系统已更新并启动
echo.
echo 本地访问: http://localhost:5173
echo 局域网访问: http://%LOCAL_IP%:5173
echo.
echo 后端窗口: PMS Backend
echo 前端窗口: PMS Frontend
echo =======================================================
pause