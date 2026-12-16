@echo off
setlocal
title DefinitiveAlign - Desinstalar
set "DST=%APPDATA%\Adobe\CEP\extensions\DefinitiveAlign"
set "DATA=%APPDATA%\DefinitiveAlign"

echo.
echo   DefinitiveAlign - Desinstalar
echo   -----------------------------
echo.
if exist "%DST%" (
  rmdir /s /q "%DST%"
  echo   Plugin removido.
) else (
  echo   O plugin ja nao estava instalado.
)
if exist "%DATA%" rmdir /s /q "%DATA%"
echo   Configuracoes apagadas.
echo.
pause
