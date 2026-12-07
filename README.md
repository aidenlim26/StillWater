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

- Grab the pale stone on the ledge at the centre of the screen, pull back, and release. Pulling down-left skips up-right. A longer pull carries the stone farther and makes more skips. There is room for a full downward pull from the ledge at both laptop sizes. The gesture also works from open water. A stationary click plunks just ahead of the ledge, and pulling upward cancels.
- Glide over the water to leave a wake. Cross the reflected pines to part their reflection.
- With the cove focused, use Left and Right to change direction. Hold and release Space for power, with maximum strength at one second. Enter makes a ring.
- Tab reaches the sound and pause buttons. Escape pauses or resumes. Switching tabs pauses the session until Resume. A lost focus cancels a held throw.
- Two wooden duck decoys and a striped buoy stay on the water. Nudge a duck on its left to push it right, or on its right to push it left. A side hit starts a drift, then the current carries the duck back. Slow crossing swells move all three objects toward and away from the ledge even while you watch. The buoy tips and swings back to its mooring. Nearby skips can rock all three as their ripples arrive.
- Other optional targets change over the session. Land a skip in a broad ripple, brush a leaf or skim between two leaves. At dusk a single leaf stays in place.
- The large white countdown shows the remaining minutes and seconds. The session runs while visible and unpaused, including when you only watch. The final throw and its rings finish before Done appears. Done returns to the opening.

## Browser checks

With the local server running, open **http://127.0.0.1:4173/tests/acceptance.html** and choose **Run checks**. Keep this tab visible. The checks exercise the game in a real, same-origin iframe. They use synthesized input for repeatable timing and inspect actual canvas dimensions, game state and Web Audio state. The audio check briefly sounds the cove and restores the previous mute preference. The audio checks render 17 seconds of the shore wash in Web Audio and measure the signal on both sides of two loop seams. Other checks cover centred launching, glancing hits, the return current, and reduced-motion rendering. Choose **Test switching tabs** for a separate real-tab check. It arms a held input and briefly opens a second local tab.

For manual checks, **http://127.0.0.1:4173/?dev&rate=10** runs the session clock at ten times real time. Throws, charge time and ring lifetimes still use real seconds. A normal launch runs at real time. The clock override requires both a local origin and the explicit dev flag.

The scene uses a bundled gouache painting, two high-density Canvas 2D layers and locally synthesized Web Audio. It follows the system reduced-motion preference and remembers mute when browser storage is available.
