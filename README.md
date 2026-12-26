# Dead Tide

A 3D survival game that runs in the browser. Gather and build on a desert island by day, survive the zombies and monsters at night, and build a boat to escape.

- Website: https://daviddef.github.io/AL---Dead-Tide/
- Game: https://daviddef.github.io/AL---Dead-Tide/play/

## What is here

- `source/game/`: the game's page and code
- `source/website/`: the website and its pictures
- `index.html`, `img/` and `play/`: the published copies, built from `source/`. Don't edit these by hand.

## Update the published copy

1. Change the files in `source/`.
2. Run `python3 publish.py`.
3. Commit and merge to `main`. GitHub Pages updates by itself, usually within a few minutes.

To bring in newer builds from a folder that holds `dead-tide/` and `dead-tide-website/`, run `python3 publish.py <folder>` instead.

GitHub Pages serves the root of the `main` branch. The game loads three.js from jsDelivr and its fonts from Google Fonts, so it needs an internet connection.

## Move to deadtide.defranceski.com

1. Add a DNS record for defranceski.com: type `CNAME`, name `deadtide`, value `daviddef.github.io`.
2. Add a file named `CNAME` here containing `deadtide.defranceski.com`.
3. Change the links above and the Dead Tide card in daviddef/Defranceski-Home.
