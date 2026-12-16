async function renderDashboard() {
  const status = document.getElementById("stats-status");

  try {
    const response = await fetch("/api/dashboard");
    let data;
    try {
      data = await response.json();
    } catch {
      data = {};
    }

    if (!response.ok) {
      const detail = typeof data.error === "string" ? `: ${data.error}` : "";
      throw new Error(`Dashboard API returned ${response.status}${detail}`);
    }

    const onderwerpen = data.onderwerpen || {};
    const huidig = data.huidige_statistieken || {};
    const weergave = data.weergave_van_de_cijfers || {};
    const woningbezetting = onderwerpen.woningbezetting_huishoudens || {};
    const energiebalans = onderwerpen.energiebalans || {};
    const groen = onderwerpen.groen_en_ruimte || {};
    const leefbaarheid = onderwerpen.leefbaarheidsscore_tevredenheid || {};

    const format = (value) => {
      if (value === null || value === undefined) return "—";
      return typeof value === "number" ? value.toLocaleString("nl-NL") : String(value);
    };

    const tiles = {
      "woningbezetting": {
        value: woningbezetting.gemiddelde_huishoudensgrootte != null
          ? `${format(woningbezetting.gemiddelde_huishoudensgrootte)} p/woning`
          : "—",
        sub: `Woningvoorraad: ${format(woningbezetting.woningvoorraad)}`,
      },
      "energiebalans": {
        value: energiebalans.gemiddeld_elektriciteitsverbruik_totaal != null
          ? `${format(energiebalans.gemiddeld_elektriciteitsverbruik_totaal)} kWh`
          : "—",
        sub: `Zonnepanelen: ${format(energiebalans.woningen_met_zonnepanelen)} woningen`,
      },
      "groen-ruimte": {
        value: groen.groen_percentage != null ? `${format(groen.groen_percentage)}%` : "—",
        sub: `${format(groen.groen_oppervlakte_m2)} m² groen`,
      },
      "leefbaarheid": {
        value: format(leefbaarheid.score),
        sub: "Leefbaarometer score",
      },
      "gemiddelde-leeftijd": {
        value: huidig.gemiddelde_leeftijd != null ? `${format(huidig.gemiddelde_leeftijd)} jr` : "—",
      },
      "leeftijd-stad": {
        value: huidig.leeftijd_van_de_stad != null ? `${format(huidig.leeftijd_van_de_stad)} jr` : "—",
      },
      "stadsniveau": {
        value: format(huidig.stadsniveau),
      },
      "aantal-inwoners": {
        value: format(huidig.aantal_inwoners),
        trend: weergave.trendindicator_inwoners,
      },
      "aantal-huizen": {
        value: format(huidig.aantal_huizen),
      },
      "bevolkingsgroei": {
        value: huidig.bevolkings_groei_pct != null
          ? `${format(huidig.bevolkings_groei_pct)}%`
          : "—",
        trend: weergave.trendindicator_inwoners,
      },
      "aantal-wijken": {
        value: format(huidig.aantal_wijken),
      },
      "groen-percentage": {
        value: huidig.groen_percentage != null ? `${format(huidig.groen_percentage)}%` : "—",
      },
    };

    for (const [key, config] of Object.entries(tiles)) {
      const card = document.querySelector(`[data-tile="${key}"]`);
      if (!card) continue;

      const value = card.querySelector(".tile-value");
      if (value) {
        value.textContent = config.value;
        value.setAttribute("aria-label", config.value === "—" ? "Cijfer niet beschikbaar" : config.value);
      }

      const sub = card.querySelector(".tile-sub");
      if (sub && config.sub) sub.textContent = config.sub;

      const trend = card.querySelector(".tile-trend");
      if (trend) {
        const trendText = config.trend == null ? "" : String(config.trend);
        trend.textContent = trendText;
        trend.style.color = trendText.startsWith("-") ? "#dc2626" : "#16a34a";
      }
    }
  } catch (error) {
    console.error("Fout bij ophalen statistieken:", error);
    if (status) {
      const details = error instanceof Error ? ` ${error.message}` : "";
      status.textContent = `Statistieken konden niet worden geladen.${details}`;
    }
  }
}

renderDashboard();