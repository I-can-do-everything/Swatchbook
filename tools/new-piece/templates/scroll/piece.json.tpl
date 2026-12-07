{
  "$schema": "../../../schema/piece.schema.json",
  "name": "__name__",
  "slug": "__slug__",
  "category": "__category__",
  "material": "__material__",
  "description": "__description__",
  "added": "__added__",
  "animated": false,
  "template": "scroll",
  "stage": "__stage__",
  "props": [
    {
      "name": "progress",
      "type": "number",
      "optional": true,
      "min": 0,
      "max": 1,
      "step": 0.01,
      "description": "Holds the effect at this point of the scroll, from 0 as the piece enters at the bottom of the viewport to 1 as it leaves at the top. Left unset, the piece follows the page."
    },
    {
      "name": "intensity",
      "type": "number",
      "default": 0.6,
      "min": 0,
      "max": 1,
      "step": 0.05,
      "description": "How far the content travels as it scrolls."
    }
  ],
  "slots": [
    {
      "name": "default",
      "description": "The content that rises into place as it scrolls into view."
    }
  ],
  "cssVars": [
    {
      "name": "--sb-__slug__-rule",
      "light": "#8c5a3a",
      "dark": "#d9a882",
      "description": "Color of the rule drawn under the content."
    }
  ],
  "example": {
    "props": {},
    "children": "<h2>Rises into place as you scroll</h2>"
  },
  "screenshot": {
    "props": { "progress": 0.3 }
  },
  "accessibility": {
    "role": "decorative",
    "notes": "Only the motion is decorative: the content inside stays readable, in place and focusable at every point of the scroll, and the drawn rule is hidden from assistive technology. With reduced motion the content sits still in its final place."
  },
  "performance": {
    "notes": "A CSS scroll-driven animation where the browser has them, which runs off the main thread. Elsewhere a passive scroll listener, attached only while the piece is on screen, moves the same animation at most once a frame.",
    "coreBytes": null,
    "mainThread": null
  }
}
