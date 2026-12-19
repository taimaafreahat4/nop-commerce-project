<div align="center">

<img src="docs/screenshots/logo.png" alt="FORGE Snow Equipment" width="120" onerror="this.style.display='none'"/>

# ⛰️ FORGE — Snow Equipment

### *Find your line. Own the mountain.*

A modern e-commerce storefront for ski & snowboard gear in Jordan, featuring an interactive **Outfit Studio** and an **AI shopping assistant**.

![Platform](https://img.shields.io/badge/platform-nopCommerce-0A3D62?style=for-the-badge)
![Market](https://img.shields.io/badge/market-Jordan%20🇯🇴-0A3D62?style=for-the-badge)
![Currency](https://img.shields.io/badge/currency-JOD-4FD1E8?style=for-the-badge)
![Languages](https://img.shields.io/badge/languages-EN%20%7C%20AR-4FD1E8?style=for-the-badge)
![Status](https://img.shields.io/badge/status-active-success?style=for-the-badge)

[Features](#-features) · [Screenshots](#-screenshots) · [Brand Identity](#-brand-identity) · [Getting Started](#-getting-started) · [Project Structure](#-project-structure) · [Roadmap](#-roadmap)

</div>

---

## 📖 About

**FORGE** is a premium snow-sports equipment store built for riders in Jordan — from first-timers to experienced skiers and snowboarders. Beyond a standard catalogue, FORGE helps customers *choose the right gear* through two guided experiences:

- 🧥 **Outfit Studio** — assemble a complete head-to-toe outfit on a visual board, with a live budget and total.
- 🐧 **AI Assistant** — a friendly penguin guide that recommends products based on the customer's level and budget, and lets them compare items side by side.

The storefront is designed with a dark-navy and glacier-cyan identity that reflects the mountain, and is fully responsive and bilingual (English / Arabic).

<div align="center">
  <img src="docs/screenshots/homepage.png" alt="FORGE homepage" width="900"/>
</div>

---

## ✨ Features

### 🛍️ Storefront
- Cinematic hero section with full-bleed mountain film and clear calls to action
- Curated collections: **Skis & Snowboards**, **Boots & Bindings**, **Protection & Goggles**, **Clothing & Accessories**
- Product cards with discount badges, original / sale pricing, quantity selector and quick *Add to cart*
- Keyword / model / part-number search with category mega-menu
- Wishlist, cart, and customer account area
- Free delivery across Jordan on orders over **JOD 50**
- Size guide and *The FORGE Journal* (editorial tips & inspiration)

### 🧥 Outfit Studio (*Build Your Outfit*)
- Six gear categories: **Helmets, Goggles, Jackets, Gloves, Snow pants, Boots**
- Live **outfit board** with a mannequin that updates as pieces are added
- Optional **budget** tracker (JOD) with running outfit total
- Search, sort (e.g. by price) and filters across the catalogue
- **Save**, **Share** and **Clear** outfits, plus a *Saved outfits* page
- One-click **Add complete outfit to cart**
- Progress indicator showing how many categories are completed

<div align="center">
  <img src="docs/screenshots/outfit-studio.png" alt="FORGE Outfit Studio" width="900"/>
</div>

### 🐧 AI Shopping Assistant
- Floating chat widget available across the site
- Recommends products from the live store catalogue, with real images and prices
- Product comparison — select two items and compare them
- Quick action chips such as **Find my gear**
- Understands Arabic and English

<div align="center">
  <img src="docs/screenshots/ai-assistant.png" alt="FORGE AI Assistant" width="380"/>
</div>

---

## 📸 Screenshots

| Homepage | Outfit Studio | AI Assistant |
|:---:|:---:|:---:|
| <img src="docs/screenshots/homepage.png" width="260"/> | <img src="docs/screenshots/outfit-studio.png" width="260"/> | <img src="docs/screenshots/ai-assistant.png" width="180"/> |
| Hero, collections & featured gear | Build and budget a full outfit | Smart product recommendations |

---

## 🎨 Brand Identity

FORGE uses a restrained, high-contrast palette inspired by deep winter skies and glacier ice.

| Role | Colour | Usage |
|---|---|---|
| **Deep Navy** | `#0F3A52` *(approx.)* | Header, hero, footer, primary surfaces |
| **Glacier Cyan** | `#4FD1E8` *(approx.)* | Buttons, accents, highlights, active states |
| **Snow White** | `#FFFFFF` | Cards and content areas |
| **Mist** | `#EEF4F7` *(approx.)* | Section backgrounds, soft panels |
| **Sale Red** | `#C62828` *(approx.)* | Discounted prices |

- **Mascot:** the FORGE penguin guide — appears in the assistant, the outfit studio and across the page.
- **Tone:** confident, adventurous and helpful — *"Create your look. Own the mountain."*
- **Typography:** bold condensed-style headlines paired with clean, readable UI text.

> 💡 Replace the approximate hex values above with the exact values from your theme's CSS variables.

---

## 🧰 Tech Stack

| Layer | Technology |
|---|---|
| E-commerce platform | **nopCommerce** (ASP.NET Core) |
| Theme | Custom FORGE theme (based on a FoxNetSoft theme) |
| Front end | HTML5, CSS3, JavaScript |
| AI assistant | Asyntai chat widget integrated with the store catalogue |
| Localisation | English & Arabic (RTL support) |
| Currency | Jordanian Dinar (JOD) |

---

## 🚀 Getting Started

### Prerequisites
- [.NET SDK](https://dotnet.microsoft.com/download) (version required by your nopCommerce release)
- SQL Server (or the database supported by your nopCommerce setup)
- Visual Studio 2022 / VS Code / Rider

### Installation

```bash
# 1. Clone the repository
git clone https://github.com/<your-username>/<your-repo>.git
cd <your-repo>

# 2. Restore dependencies
dotnet restore

# 3. Build the solution
dotnet build

# 4. Run the application
dotnet run --project <path-to-Nop.Web-project>
```

Then open **http://localhost:5000** (or the URL printed in the terminal) and complete the nopCommerce installation wizard.

### Configuration

| Setting | Where | Notes |
|---|---|---|
| Database connection | `App_Data/appsettings.json` | Created by the installation wizard |
| Theme | *Admin → Configuration → Themes* | Select the **FORGE** theme |
| Currency & language | *Admin → Configuration → Currencies / Languages* | JOD, English, Arabic |
| AI assistant | Widget script in the layout / plugin settings | Add your Asyntai site key |

---

## 📁 Project Structure

```text
├── docs/
│   └── screenshots/        # README images
├── Presentation/
│   └── Nop.Web/
│       ├── Themes/FORGE/   # Theme views, styles and scripts
│       └── wwwroot/        # Static assets
├── Plugins/                # Custom plugins (e.g. Outfit Studio)
└── README.md
```

> Adjust this tree to match your actual repository layout.

---

## 🗺️ Roadmap

- [x] Homepage, collections and product listing
- [x] Outfit Studio with budget and live total
- [x] AI assistant with product recommendations & comparison
- [x] English / Arabic support
- [ ] Share outfit via public link
- [ ] Size recommendation based on height & weight
- [ ] Customer reviews and ratings
- [ ] Order tracking page

---

## 🤝 Contributing

Contributions, issues and feature requests are welcome.

1. Fork the project
2. Create your feature branch: `git checkout -b feature/amazing-feature`
3. Commit your changes: `git commit -m "Add amazing feature"`
4. Push to the branch: `git push origin feature/amazing-feature`
5. Open a Pull Request

---

## 📄 License

Distributed under the MIT License. See [`LICENSE`](LICENSE) for more information.

> ⚠️ nopCommerce and third-party themes/plugins are subject to their own licences. Check them before redistributing.

---

<div align="center">

**FORGE — Beyond the everyday.** 🏔️

Made with ❄️ in Jordan

</div>
