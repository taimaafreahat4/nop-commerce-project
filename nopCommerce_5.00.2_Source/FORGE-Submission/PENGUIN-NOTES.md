# FORGE penguin assistant

The supplied transparent PNG is preserved unchanged in `wwwroot/forge-assistant/penguin.png`. The mascot uses the existing nopCommerce Razor theme and JavaScript chat endpoint.

## Interaction

- The floating penguin opens the conversation on click, keyboard activation or touch.
- Independent eye patches follow the cursor with interpolation and bounded movement.
- SVG masks isolate the flippers for waving and thinking gestures.
- The six character states are idle, hover, thinking, talking, happy and sleeping.
- Sleeping begins after 90 seconds of inactivity while the panel is closed.
- A notification dot appears when a reply arrives while the conversation is minimized.
- The header contains separate minimize and close controls. Both retain the current conversation.
- Reduced-motion preferences disable animated movement. Background tabs pause animation.

## Implementation

The Razor partial is `Themes/Forge/Views/Shared/_ForgePenguin.cshtml`. Animation and state management are in `wwwroot/forge-assistant/mascot.css` and `mascot.js`. The existing `chat.js` emits events when the panel opens, closes, starts searching or receives a reply.

Eye and flipper movement use image patches from the supplied artwork. The source is a single illustration, so articulated movement and closed eyelids are approximations.

## Verification

- The project builds successfully.
- The storefront and image return HTTP 200.
- Automated controller tests cover all six animation states, sleep and wake, cursor interpolation, reduced motion, notification state, visibility changes and cleanup.
- Script interaction tests cover panel opening, minimizing, closing, pending requests, replies and clickable product cards.
- Live catalog requests continue returning product recommendations.
- The final visual review in the desktop browser could not be completed because its window was minimized and the available UI tool could not restore it.

The external AI model still requires a configured provider API key. Local catalog retrieval remains available.
