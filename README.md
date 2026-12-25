# Valley Lift

An open-world helicopter game that runs in the browser. You used to be somebody. Now you have one old unarmed helicopter,
two tents, and Dagny Hale on the radio, in a valley that five factions think is theirs. You carry things.

This is an early version: one small piece of the valley, a camp, a town, and the first handful of jobs, by day, by night
and in the rain.

## Playing it

You need [Node.js](https://nodejs.org) 22.12 or newer and a browser from the last two years or so.

```
npm ci
npm run dev
```

Then open http://localhost:5173. A controller is best. Plug it in and press a button.

|                       | Controller             | Keyboard and mouse        | Touch                    |
| --------------------- | ---------------------- | ------------------------- | ------------------------ |
| Lean, so go somewhere | Left stick             | W A S D                   | Left thumb               |
| Up and down           | Right and left trigger | Space and Shift           | Right thumb, up and down |
| Turn the nose         | Bumpers                | Q and E                   | Right thumb, sideways    |
| Look around           | Right stick            | Mouse, with a button held |                          |
| Engine                | X                      | R                         | Engine button            |
| Take a job            | A, or B for not now    | Enter, or Backspace       | Tap the paper            |
| Answer on the radio   | A or B                 | 1 or 2                    | Tap the answer           |
| Another view          | Y                      | V                         | Camera button            |
| Landing light         | Down on the cross      | L                         | Light button             |
| Rest at the camp      | Up on the cross        | T                         | Tap the words            |

Let go of everything and it stops and hovers. The pause menu has the full list, and settings for how much help you get.

If it runs badly, or well, **Options → Show frame rate** puts one line at the bottom of the screen: frames a second, how
long the graphics card takes for one, how sharp the picture is, and what draws it. That line is the most useful thing
anyone can send us.

## Working on it

`CLAUDE.md` says how the code is laid out and how to check it. `docs/` holds the reasons
([architecture](docs/architecture.md), [flight model](docs/flight-model.md)), what the game wants to be
([design](docs/design.md)), what comes next ([roadmap](docs/roadmap.md)) and what has happened ([log](docs/log.md)).

All names, words, models, textures and sounds are made for this game.
