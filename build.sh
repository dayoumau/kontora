#!/bin/sh
# Склеивает исходники из src/ в один файл index.html (его и раздаёт GitHub Pages)
cd "$(dirname "$0")"
{
  echo '<!doctype html>'
  echo '<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">'
  cat src/head.html
  echo '</head><body style="margin:0">'
  cat src/body.html
  echo '<script>'
  cat src/01_data.js src/02_world.js src/03_scene.js src/04_render.js src/05_sim_core.js src/06_sim_game.js src/06b_meta.js src/07_talk.js src/08_ui.js src/08b_tutorial.js src/09_main.js
  echo '</script>'
  echo '</body></html>'
} > index.html
wc -c index.html
