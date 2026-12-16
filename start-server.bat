@echo off
chcp 65001 >nul
title Rihlat Times server
cd /d "%~dp0"
echo تشغيل رحلة تايمز... اترك هذه النافذة مفتوحة
echo الرابط على هذا الجهاز: http://localhost:3000
node server.js
pause
