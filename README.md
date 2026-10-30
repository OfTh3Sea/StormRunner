<img width="4440" height="2360" alt="stormrunner_poster" src="https://github.com/user-attachments/assets/3efcb62e-0400-4d7a-93bf-031525a0f264" />

# 🌪️ Storm Runner

**A browser-based storm survival platformer — made by Rowan (age 9)**

---

## 🎮 About the Game

Storm Runner is a side-scrolling survival game where deadly weather obstacles block your entire path — and the only way to survive is to **jump**. Standing still means getting hit every single time. Each level gets faster, the gaps get tighter, and the storms get wilder.

Built with **React + HTML5 Canvas**. No libraries. No game engine. Just code.

---

## ⚡ How to Play

| Control | Action |
|---|---|
| `↑` or `SPACE` | Jump |
| `↑` again mid-air | Double Jump |
| Mobile | Tap the JUMP button |

> **Standing still = instant death. You MUST jump to survive.**

---

## 🌩️ Obstacles

| Obstacle | Description |
|---|---|
| 🌪️ **Tornado (small)** | Fills the ground lane — jump over it |
| 🌪️ **Tornado (big)** | Taller — needs a higher jump or double jump |
| 🪨 **Rock** | Low and fast — jump just before it hits |
| 🪨 **Boulder** | Bigger rock, less room to misjudge |
| 💨 **Wind Wall** | Full-screen barrier — jump the whole thing |
| 🌨️ **Hail Column** | Pillar of hailstones — clear it completely |
| ⚡ **Lightning** | Hangs in mid-air — time your jump arc carefully |

---

## 📈 Difficulty Progression

The game uses a wave system that scales with your score:

| Level | Score | What Changes |
|---|---|---|
| 1 | 0 – 600 | Single small obstacles, generous gaps |
| 2 | 600 – 1200 | Double obstacles, hail columns introduced |
| 3 | 1200 – 1800 | Big tornadoes, lightning bolts appear |
| 4 | 1800 – 2400 | Triple combos, mixed air and ground obstacles |
| 5 | 2400+ | Double big tornadoes, wind walls, relentless pace |

Speed increases by **+0.7 px/frame** each level.

---

## 🏆 Score Titles

| Score | Title |
|---|---|
| 400+ | 🌪️ Storm Runner |
| 1200+ | ⚡ Storm Chaser |
| 3000+ | 🏆 Storm Legend |

---

## 🛠️ Built With

- **React** (functional components + hooks)
- **HTML5 Canvas API** (game loop, all rendering)
- **requestAnimationFrame** (60fps game loop)
- **Google Fonts** — Creepster, Oswald
- Zero external game libraries

---

## 📁 File Structure

```
StormRunner.jsx    ← The entire game in one React component
README.md          ← You are here
```

---

## 🚀 Running the Game

This is a single React component. To run it:

1. Drop `StormRunner.jsx` into any React project
2. Import and render it as the root component
3. Or paste it into [Open in Claude](https://claude.ai) as an artifact — it runs instantly in the browser

```jsx
import StormRunner from "./StormRunner";

export default function App() {
  return <StormRunner />;
}
```

---

## 👾 About the Co Developer

**Rowan** is 9 years old and lives in Tornado Alley in the United States.  
He is obsessed with weather, tornadoes, and natural disasters.  
This game came from his brain. The code helped bring it to life.

> *"Why do they call it an earthquake if it doesn't shake the entire earth?"*
> — Rowan, future meteorologist 🌪️

---

## 📜 License

Free to play. Free to learn from. Built with love.  
Made by Rowan with the help of his mom. 
