@echo off
rem One click: build the plugin, prepare the working directory and the "gamebot" dsh profile, start dsh.
rem The team of agents begins on its own; the team panel in the web UI shows the members and has the stop button.
cd /d "%~dp0plugin"
if not exist node_modules call pnpm install || goto :failed
call pnpm start || goto :failed
goto :eof
:failed
echo.
echo Start failed. See the messages above.
pause
