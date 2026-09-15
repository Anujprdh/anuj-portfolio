#!/bin/zsh
# Double-click this file in Finder to run the site locally.
#
# Why a server is needed: the site reads its text from /content/*.json using
# fetch(), and browsers block fetch on file:// URLs for security. Any static
# server fixes it — this just picks the Python one that ships with macOS.
cd "$(dirname "$0")" || exit 1
PORT=8000
echo "Serving $(pwd) at http://localhost:$PORT"
( sleep 1; open "http://localhost:$PORT" ) &
python3 -m http.server "$PORT"
