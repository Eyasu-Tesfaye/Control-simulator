# Control Systems — Assignment 1: Interactive Time-Domain Analysis Simulator

**Course:** Control Systems  
**Topic:** 1st-, 2nd-, and 3rd-Order LTI Systems — Pole Locations vs. Time Response  
**Team (Pair, 2 Students Max):** Eyasu Tesfaye & Abenezer

---

## Overview

This web-based simulator supports time-domain analysis of 1st-, 2nd-, and 3rd-order Linear Time-Invariant (LTI) systems. Users enter numeric model parameters, select standard test excitations, inspect pole locations on the complex $s$-plane, and examine how pole geometry shapes transient and steady-state time responses.

---

## Work Division

| Area                | Eyasu Tesfaye                                                                  | Abenezer Ferede                                                                                                           |
| :------------------ | :----------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------ |
| **Models & Inputs** | 1st- & 2nd-order ($K, \tau, \omega_n, \zeta$), inputs/sliders, damping presets | 3rd-order ($K$, poles/polynomial), inputs/sliders, test inputs ($\delta(t), u(t), t\cdot u(t), \frac{1}{2}t^2\cdot u(t)$) |
| **Math Solver**     | Poles & responses for 1st- & 2nd-order across all 4 inputs                     | Poles & responses for 3rd-order across all 4 inputs                                                                       |
| **Visualization**   | Complex $s$-plane plot, LHP/RHP regions, damping angles, pole readout          | Time-domain plot ($y(t)$, $r(t)$), time-window controls, hover readouts                                                   |
| **Analysis**        | Transient & steady-state metrics ($t_r, t_s, t_p, \%OS, e_{ss}$, stability)    | Pole-to-response insights (pole location, $j\omega$ distance, damping, 3rd-pole effect)                                   |

---

## Module Architecture

Each system order is organized into its own module structure:

```text
control-simulator/
├── public/                               # Static assets & icons
├── src/
│   ├── modules/
│   │   ├── eyasu/
│   │   │   ├── FirstOrderModule.tsx      # 1st-Order LTI system module
│   │   │   └── SecondOrderModule.tsx     # 2nd-Order LTI system module
│   │   └── abenezer/
│   │       ├── ThirdOrderModule.tsx      # 3rd-Order LTI system module
│   │       ├── components/               # 3rd-order subcomponents
│   │       └── math/                     # 3rd-order numerical solvers
│   ├── App.tsx                           # Main application layout & navigation
│   ├── index.css                         # Global styles & Tailwind CSS import
│   ├── main.tsx                          # React root entry point
│   └── vite-env.d.ts                     # TypeScript environment definitions
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
```

---

## Simulator Capabilities

1. **System Orders & Direct Numeric Inputs**
   - **1st-Order:** $G(s) = \dfrac{K}{\tau s + 1} = \dfrac{K/\tau}{s + 1/\tau}$ with numeric inputs and sliders for DC gain $K$ and time constant $\tau \neq 0$ (pole at $s = -1/\tau$).
   - **2nd-Order:** $G(s) = \dfrac{K\omega_n^2}{s^2 + 2\zeta\omega_n s + \omega_n^2}$ with numeric inputs and sliders for DC gain $K$, natural frequency $\omega_n > 0$, and damping ratio $\zeta$ across underdamped, critically damped, overdamped, undamped, and unstable regimes.
   - **3rd-Order:** Numeric parameterization of 3rd-order dynamics (including dominant pole pair and third-pole or polynomial inputs).

2. **Standard Test Signals**
   - Impulse: $r(t) = \delta(t)$
   - Unit Step: $r(t) = u(t)$
   - Unit Ramp: $r(t) = t \cdot u(t)$
   - Parabolic / Acceleration: $r(t) = \frac{1}{2}t^2 \cdot u(t)$

3. **Complex $s$-Plane Pole Display**
   - Plots poles on $\text{Re}(s)$ vs. $\text{Im}(s)$ with numerical coordinates, LHP/RHP regions, damping angle cues, and zoom/pan controls.

4. **Time-Domain Response & Analytical Metrics**
   - Plots system output $y(t)$, optional reference input $r(t)$, and error $e(t) = r(t) - y(t)$ over a configurable time window with playback and hover readouts.
   - Computes stability status, delay time ($t_d$), rise time ($t_r$), peak time ($t_p$), percent overshoot ($\%OS$), settling time ($t_s$), and steady-state value/error ($e_{ss}$).

---

## Summary of Comparative Observations (1st-, 2nd-, & 3rd-Order Systems)

- **1st-Order vs. 2nd-Order:** A 1st-order system with a single real LHP pole produces non-oscillatory exponential rise/decay to a step input without overshoot, with settling speed set by time constant $\tau$ (distance from the imaginary axis). A 2nd-order system introduces complex conjugate poles when underdamped ($0 < \zeta < 1$), producing damped oscillations at frequency $\omega_d = \omega_n\sqrt{1-\zeta^2}$, overshoot governed by damping ratio/angle, and faster rise/transient behavior depending on pole placement.
- **2nd-Order vs. 3rd-Order:** Adding a third pole introduces an additional exponential or oscillatory mode. When the third pole lies well to the left of dominant complex poles (significantly faster decay), the 3rd-order response closely resembles the 2nd-order approximation; when closer to the $j\omega$-axis or in the RHP, it noticeably modifies transient speed, overshoot/shape, or stability.
- **Pole Location & Test Signal Effects:** Open-LHP poles decay over time for bounded inputs, poles on the $j\omega$-axis produce sustained oscillations, and RHP poles cause unbounded growth (instability). Higher-order test signals (ramp and parabolic compared to step and impulse) increase tracking demand and affect steady-state error behavior.

---

## Running the Simulator Locally

### Prerequisites

- **Node.js** (v18+ recommended) and **npm**

### Steps

1. Clone the repository:

```bash
git clone [https://github.com/Eyasu-Tesfaye/Control-simulator.git](https://github.com/Eyasu-Tesfaye/Control-simulator.git)
cd Control-simulator
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Run Development Server

```bash
npm run dev
```

The application will start locally at:

```
http://localhost:3000
```

Open this URL in your web browser to interact with the simulator.

### 4. Build for Production

To generate a production-ready optimized build:

```bash
npm run build
```

To locally preview the production build:

```bash
npm run preview
```

## Academic Integrity & References

Developed for **Control Systems Assignment 1**:

- Ogata, K. _Modern Control Engineering_, 5th Edition.
- Nise, N. S. _Control Systems Engineering_, 8th Edition.
- Dorf, R. C., & Bishop, R. H. _Modern Control Systems_, 13th Edition.
