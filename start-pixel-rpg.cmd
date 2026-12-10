@echo off
chcp 65001 >nul
title 柳渡 · 像素RPG 启动器
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo 未检测到 Node.js，请先安装 Node.js（建议 v18+）后再双击运行。
  pause
  exit /b 1
)

echo ================================================
echo   柳渡 · 俯视角像素 RPG 本地启动器
echo   启动后将自动在默认浏览器打开游戏
echo   （保持此窗口开启以维持本地服务，关闭即停止）
echo ================================================
echo.

node "%~dp0prototypes\pixel-rpg\serve.mjs" --port 8134 --open
if errorlevel 1 (
  echo.
  echo 启动失败，请查看上方报错信息。
  pause
  exit /b 1
)
