@echo off
setlocal
set PROMPT="Read AGENTS.md and WEBSITE_STATE.md. Check existing files, complete the next unchecked [ ] task for the website, and update WEBSITE_STATE.md after every change."

:loop
findstr /C:"- [ ]" WEBSITE_STATE.md >nul
if %ERRORLEVEL% NEQ 0 goto finished

echo ==================================================
echo [1/3] Running Claude Code...
echo ==================================================
claude -p %PROMPT% --permission-mode acceptEdits
findstr /C:"- [ ]" WEBSITE_STATE.md >nul
if %ERRORLEVEL% NEQ 0 goto finished

echo ==================================================
echo [2/3] Claude paused or hit limit. Switching to Codex...
echo ==================================================
codex exec --full-auto %PROMPT%
findstr /C:"- [ ]" WEBSITE_STATE.md >nul
if %ERRORLEVEL% NEQ 0 goto finished

echo ==================================================
echo [3/3] Codex paused or hit limit. Switching to Antigravity...
echo ==================================================
agy -p %PROMPT% --mode accept-edits
findstr /C:"- [ ]" WEBSITE_STATE.md >nul
if %ERRORLEVEL% NEQ 0 goto finished

echo All three tools paused or hit limits. Waiting 60 seconds before retrying...
timeout /t 60 /nobreak
goto loop

:finished
echo ==================================================
echo All checklist items in WEBSITE_STATE.md are complete!
echo ==================================================