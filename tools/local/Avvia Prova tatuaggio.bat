@echo off
title Prova tatuaggio
if not exist "%~dp0app\avvio.ps1" (
  echo.
  echo   Prima estrai lo zip: tasto destro sul file zip, poi "Estrai tutto".
  echo   Dopo apri "Avvia Prova tatuaggio" dalla cartella estratta.
  echo.
  pause
  exit /b 1
)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0app\avvio.ps1"
if errorlevel 1 pause
