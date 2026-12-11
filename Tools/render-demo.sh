#!/usr/bin/env bash
# Renders a 5-minute listening demo of the adaptive soundscape using the app's real
# engine and synthesiser driven by a scripted test heart-rate curve.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p .build
swiftc -O MindStrong/Core/*.swift Tools/SoundDemo/main.swift -o .build/mindstrong-sound-demo
.build/mindstrong-sound-demo "${1:-mindstrong-demo.wav}"
