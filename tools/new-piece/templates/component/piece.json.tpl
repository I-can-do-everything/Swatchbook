{
  "$schema": "../../../schema/piece.schema.json",
  "name": "__name__",
  "slug": "__slug__",
  "category": "__category__",
  "material": "__material__",
  "description": "__description__",
  "added": "__added__",
  "animated": false,
  "template": "component",
  "stage": "__stage__",
  "props": [
    {
      "name": "pressed",
      "type": "boolean",
      "default": false,
      "bindable": true,
      "description": "Whether the button is pressed. Two-way bindable in every framework."
    },
    {
      "name": "disabled",
      "type": "boolean",
      "default": false,
      "description": "Stops the button from being pressed or focused."
    }
  ],
  "slots": [
    {
      "name": "default",
      "description": "The button label."
    }
  ],
  "cssVars": [
    {
      "name": "--sb-__slug__-surface",
      "light": "#f3eee4",
      "dark": "#262421",
      "description": "Button background."
    },
    {
      "name": "--sb-__slug__-text",
      "light": "#26231f",
      "dark": "#ede6d8",
      "description": "Label color."
    },
    {
      "name": "--sb-__slug__-pressed",
      "light": "#d9e2ea",
      "dark": "#3a4654",
      "description": "Background while pressed."
    },
    {
      "name": "--sb-__slug__-edge",
      "light": "#6f675b",
      "dark": "#a39a8a",
      "description": "Border color."
    },
    {
      "name": "--sb-__slug__-focus",
      "light": "#1f5f99",
      "dark": "#8cc2f2",
      "description": "Focus ring color."
    }
  ],
  "example": {
    "props": {},
    "children": "Show grain"
  },
  "accessibility": {
    "role": "interactive",
    "pattern": "button",
    "notes": "A toggle button with aria-pressed. Space and Enter toggle it, and it works in a form as a plain button.",
    "keyboard": [
      {
        "name": "Space presses the button",
        "focus": "button",
        "keys": [
          "Space"
        ],
        "expect": [
          {
            "selector": "button",
            "attribute": "aria-pressed",
            "equals": "true"
          },
          {
            "event": "pressedChange",
            "detail": true
          }
        ]
      },
      {
        "name": "Enter releases it",
        "keys": [
          "Enter"
        ],
        "expect": [
          {
            "focused": "button"
          },
          {
            "selector": "button",
            "attribute": "aria-pressed",
            "equals": "false"
          },
          {
            "event": "pressedChange",
            "detail": false
          }
        ]
      }
    ]
  },
  "performance": {
    "notes": "Markup and CSS only. The press uses a CSS transition that reduced motion turns off.",
    "coreBytes": null,
    "mainThread": null
  }
}
