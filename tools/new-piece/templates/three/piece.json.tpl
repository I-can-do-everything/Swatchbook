{
  "$schema": "../../../schema/piece.schema.json",
  "name": "__name__",
  "slug": "__slug__",
  "category": "__category__",
  "material": "__material__",
  "description": "__description__",
  "added": "__added__",
  "animated": true,
  "template": "three",
  "stage": "__stage__",
  "props": [
    {
      "name": "seed",
      "type": "number",
      "default": 1,
      "min": 0,
      "max": 9999,
      "step": 1,
      "description": "Seed for every random choice. The same seed always draws the same picture."
    },
    {
      "name": "time",
      "type": "number",
      "optional": true,
      "min": 0,
      "max": 60,
      "step": 0.1,
      "unit": "s",
      "description": "A fixed time in seconds. When set, the piece draws that frame and does not animate."
    },
    {
      "name": "paused",
      "type": "boolean",
      "default": false,
      "description": "Stops the animation on the current frame."
    },
    {
      "name": "speed",
      "type": "number",
      "default": 1,
      "min": 0,
      "max": 3,
      "step": 0.05,
      "description": "How fast the animation runs. 1 is the designed speed."
    },
    {
      "name": "intensity",
      "type": "number",
      "default": 0.6,
      "min": 0,
      "max": 1,
      "step": 0.05,
      "description": "How far the pebbles drift and how much the scene follows the pointer."
    }
  ],
  "slots": [
    {
      "name": "default",
      "description": "Content shown on top of the scene, such as a headline."
    }
  ],
  "cssVars": [
    {
      "name": "--sb-__slug__-ground",
      "light": "#efe8dc",
      "dark": "#1c1b19",
      "description": "Background color."
    },
    {
      "name": "--sb-__slug__-clay",
      "light": "#c98f6b",
      "dark": "#b9876a",
      "description": "Color of the clay shapes."
    }
  ],
  "peerDependencies": {
    "three": "^0.187.0"
  },
  "example": {
    "props": {},
    "children": ""
  },
  "screenshot": {
    "seed": 1,
    "time": 2
  },
  "accessibility": {
    "role": "decorative",
    "notes": "The drawing is hidden from assistive technology. Content placed inside the piece stays readable and focusable."
  },
  "performance": {
    "notes": "A three.js scene of a few low-poly shapes. It renders only while on screen and releases its WebGL context after a second off screen.",
    "coreBytes": null,
    "mainThread": null
  }
}
