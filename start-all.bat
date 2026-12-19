@echo off
rem Starts the whole SKILL_TO_EMP project: local MongoDB (if Docker is running), API and client.
rem The API uses MONGODB_URI from server\.env (Atlas by default); the Docker container is a fallback.
cd /d "%~dp0"

if not exist node_modules (
  echo Installing dependencies...
  call npm install || goto :fail
)
if not exist server\.env (
  echo server\.env is missing. Copy server\.env.example to server\.env and fill it in.
  goto :fail
)

docker info >nul 2>&1
if %errorlevel%==0 (
  docker start skill-mongo >nul 2>&1 || docker run -d --name skill-mongo -p 127.0.0.1:27017:27017 -v skill-mongo-data:/data/db mongo:7 >nul
  echo Local MongoDB container skill-mongo is running.
) else (
  echo Docker is not running: skipping the local MongoDB. The API will use server\.env.
)

start "SKILL_TO_EMP API :5000" cmd /k npm run dev:server
start "SKILL_TO_EMP client :5173" cmd /k npm run dev:client

echo Waiting for the client...
timeout /t 6 /nobreak >nul
start "" http://localhost:5173
echo API:    http://localhost:5000/api/health
echo Client: http://localhost:5173
echo Close the two windows to stop.
exit /b 0

:fail
pause
exit /b 1
