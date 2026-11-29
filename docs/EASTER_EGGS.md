# Easter eggs (for developers)

The same list appears on the admin page under **Easter eggs**. Code: `web/assets/eggs.js`.

| Egg | How to activate | Where | Difficulty |
|---|---|---|---|
| Rover's last message | Tap the “Demo only” label 5 times quickly | Any page (header or footer) | Easy |
| Rover's last message | Type mars | Any page, outside text boxes | Needs a keyboard |
| Gravity fact | Type moon | Any page, outside text boxes | Needs a keyboard |
| Confetti launch | Press ↑ ↑ ↓ ↓ ← → ← → B A | Any page, outside text boxes | For those who know |
| Bonus celebration | Pass a challenge with its bonus | Challenge page | Earned |

On small screens the “Demo only” label is inside the menu button and at the foot of each page.
Confetti is skipped when motion or confetti is turned off in Settings.

To add one: add it to `EGG_GUIDE` and the handlers in `eggs.js`, then add a row here.
