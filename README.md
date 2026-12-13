# FittioMe — Diet & Fitness Tracker

A full-stack, self-hosted web application for tracking daily macronutrient intake, managing custom recipes and pantry inventory, and logging strength training workouts with an integrated rest timer. Built with an ASP.NET Core backend and a React + TypeScript Progressive Web App (PWA) frontend for seamless off-site mobile usage on iOS and Android.

## Screenshots

### Theme & Localization Comparison (Dark/PL vs. Light/EN)
<p align="center">
  <img src="docs/images/meal-plan-dark-pl.jpg" alt="Meal Plan — Dark Mode (PL)" width="280" />
  &nbsp;&nbsp;&nbsp;&nbsp;
  <img src="docs/images/meal-plan-light-en.jpg" alt="Meal Plan — Light Mode (EN)" width="280" />
</p>

### Core Modules (Recipes, Workout Planner & Settings)
<p align="center">
  <img src="docs/images/recipes.jpg" alt="Recipes & AI Macro" width="240" />
  &nbsp;&nbsp;
  <img src="docs/images/workout.jpg" alt="Workout Planner & Timer" width="240" />
  &nbsp;&nbsp;
  <img src="docs/images/settings.jpg" alt="Settings & API Keys" width="240" />
</p>

## Features

* **Daily Nutrition & Macro Tracking:** Log meals across Breakfast, Lunch, Dinner, and Snacks with real-time progress tracking for calories, protein, carbohydrates, and fats.
* **AI Meal & Macro Recommendations:** Generate meal suggestions tailored to remaining daily macronutrient targets using Groq LLM inference (`openai/gpt-oss-120b`) and Tavily search integration.
* **Recipe & Pantry Inventory:** Create, categorize, and store custom recipes with step-by-step preparation instructions and a fridge/pantry drawer (`FridgeDrawer`) for tracking available ingredients.
* **Strength Workout Logger & Rest Timer:** Log sets, reps, and weights during workouts with a built-in rest countdown timer powered by the Web Audio API for reliable audio alerts on mobile browsers (including iOS Safari).
* **Mobile PWA & Remote Access:** Installable on iOS and Android home screens in full-screen standalone mode and accessible outside the local network via Tailscale VPN.

## Tech Stack

* **Backend:** C#, ASP.NET Core Web API, Entity Framework Core, SQLite, Scalar (OpenAPI documentation)
* **Frontend:** React, TypeScript, Vite, CSS3, Web Audio API
* **AI & Search Services:** Groq API, Tavily API
* **Infrastructure & Deployment:** Docker, Docker Compose, Nginx, Tailscale

## Project Structure

```text
DietAndFitnessTracker/
├── FittioMe.Api/           # ASP.NET Core Web API, EF Core DbContext & AI services
│   ├── Controllers/        # REST API endpoints
│   ├── Data/               # NutriDbContext & SQLite configuration
│   ├── Services/           # Nutrition AI & business logic services
│   └── appsettings.json    # Database connection string & AiConfig template
├── FittioMe.Web/           # React + TypeScript SPA, PWA manifest & Nginx config
│   ├── public/             # Static assets, manifest.json, apple-touch-icon.png
│   └── src/                # Components (WorkoutTab, NutritionTab, RecipesTab, FridgeDrawer, SettingsView)
├── docs/images/            # Application screenshots for documentation
├── docker-compose.yml      # Multi-container orchestration (API + Web)
└── .env.example            # Environment variables template for Docker Compose
```

## Getting Started

### Prerequisites

* [Docker](https://www.docker.com/) & Docker Compose installed on the host machine
* Free API keys from [Groq Console](https://console.groq.com/) and [Tavily](https://tavily.com/)

### Quick Start (Single Command)

1. **Clone the repository:**
   ```bash
   git clone https://github.com/WiktrN/DietAndFitnessTracker.git
   cd DietAndFitnessTracker
   ```

2. **Create the environment file:**
   Copy the example environment file to `.env` in the root directory:
   ```bash
   cp .env.example .env
   ```

3. **Build and start the application:**
   ```bash
   docker compose up -d --build
   ```

4. **Access the application:**
   * **Web App:** `http://localhost:<WEB_PORT>` (check mapped port via `docker compose ps` or `docker-compose.yml`)
   * **API Docs (Scalar UI in Development):** `http://localhost:<API_PORT>/scalar/v1`

### API Keys Configuration (Server-Wide vs. Per-Device)

FittioMe supports two ways of providing Groq and Tavily API credentials:

1. **Global / Server-Side via `.env` (Recommended for Multi-Device Use):**
   Configure the keys once in the root `.env` file before starting the Docker containers (mapped to `AiConfig__ApiKey` and `AiConfig__TavilyApiKey` in `FittioMe.Api/appsettings.json`). This makes AI meal recommendations available across all connected devices (desktop, iOS, Android) automatically:
   ```env
   AiConfig__ApiKey=your_groq_api_key_here
   AiConfig__TavilyApiKey=your_tavily_api_key_here
   ```

2. **Per-Device via In-App Settings (`SettingsView`):**
   You can also enter your Groq and Tavily API keys directly inside the application's **Settings** menu. Keys entered through the UI are stored locally in the browser's storage (`localStorage`) and apply **only to that specific device and browser**.

## Mobile PWA & Remote Access (Tailscale)

To use FittioMe at the gym over cellular data (LTE/5G) without exposing ports to the public internet:

1. Install and sign in to **Tailscale** on both your Docker host machine and your smartphone (iOS / Android).
2. Ensure your host machine does not enter sleep mode while you are away.
3. Open `http://<HOST_TAILSCALE_IP>:<WEB_PORT>` in Safari (iOS) or Chrome (Android).
4. Add the page to your Home Screen (**Share -> Add to Home Screen** on iOS, or **Menu -> Install App** on Android) to launch FittioMe in full-screen standalone mode.

## License

This project is licensed under the terms of the `LICENSE` file included in the repository.
