# Stillwater

A quiet, illustrated stone-skipping game for a laptop. Choose 5, 7 or 10 minutes. Seven minutes is selected on first opening.

## Play

Open `index.html` in a modern desktop browser with the project files together. On a Mac, run this from the project directory:

```sh
open index.html
```

To serve the game locally on macOS, Windows or Linux:

```sh
python3 -m http.server 4173 --bind 127.0.0.1
```

Open **http://127.0.0.1:4173/**. On Windows with the Python launcher, use `py -m http.server 4173 --bind 127.0.0.1`. The game has no build step, dependencies to install or external asset requests.

## Controls

- Aim over water, hold the primary click, then release. A tap plunks, half a second gives a few skips, and a one-second hold reaches full strength. The pointer can stay still.
- Glide over the water to leave a wake. Cross the reflected pines to part their reflection.
- With the cove focused, use Left and Right to aim, hold and release Space to throw, or press Enter to make a ring.
- Tab reaches the sound and pause buttons. Escape pauses or resumes. Switching tabs pauses the session until Resume. A lost focus cancels a held throw.
- The session runs while visible and unpaused, including when you only watch. The final throw and its rings finish before Done appears. Done returns to the opening.

## Browser checks

With the local server running, open **http://127.0.0.1:4173/tests/acceptance.html** and choose **Run checks**. Keep this tab visible. The checks exercise the game in a real, same-origin iframe. They use synthesized input for repeatable timing and inspect actual canvas dimensions, game state and Web Audio state. The audio check briefly sounds the cove and restores the previous mute preference. The reduced-motion check compares rendered pixels under both motion preferences. Choose **Test switching tabs** for a separate real-tab check. It arms a held input and briefly opens a second local tab.

For manual checks, **http://127.0.0.1:4173/?dev&rate=10** runs the session clock at ten times real time. Throws, charge time and ring lifetimes still use real seconds. A normal launch runs at real time. The clock override requires both a local origin and the explicit dev flag.

The scene uses a bundled gouache painting, two high-density Canvas 2D layers and locally synthesized Web Audio. It follows the system reduced-motion preference and remembers mute when browser storage is available.
