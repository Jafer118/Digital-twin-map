if (document.getElementById('map') && window.L) {
    // 1. Initialiseer de kaart gecentreerd op Melick
    const map = L.map('map', {
        minZoom: 0,
        maxZoom: 19,
        maxBounds: [[-85, -180], [85, 180]],
        maxBoundsViscosity: 1
    }).setView([51.1588, 6.0159], 14);

    // 2. Voeg de OpenStreetMap achtergrondlaag toe
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        noWrap: true,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    }).addTo(map);

    const meldingEl = document.getElementById('melding');
    const collectieKleuren = {
        meldingen: { naam: 'Meldingen', kleur: '#e53935' },
        organisatie: { naam: 'Organisatie', kleur: '#8e24aa' },
        locatie: { naam: 'Locatie', kleur: '#1e88e5' },
        activiteit: { naam: 'Activiteit', kleur: '#43a047' },
        routes: { naam: 'Routes', kleur: '#fb8c00' },
        voorzieningen: { naam: 'Voorzieningen', kleur: '#00897b' },
        kadaster: { naam: 'Kadaster', kleur: '#5d4037' }
    };
    const legendaEl = document.getElementById('legenda');
    const lagen = {};
    const detailsContentEl = document.getElementById('details-content');
    const zoekbareLocaties = [];
    const zoekvelden = [
        document.getElementById('map-search'),
        document.getElementById('details-search')
    ];

    function toonDetails(collectie, naam, adres, info) {
        detailsContentEl.replaceChildren();

        const heading = document.createElement('div');
        heading.className = 'details-feature-heading';
        const pin = document.createElement('span');
        pin.className = 'details-feature-pin';
        pin.textContent = '●';
        pin.style.color = (collectieKleuren[collectie] || { kleur: '#757575' }).kleur;
        const title = document.createElement('h2');
        title.textContent = naam || 'Locatie';
        heading.append(pin, title);
        detailsContentEl.appendChild(heading);

        if (adres) {
            const address = document.createElement('p');
            address.className = 'details-address';
            address.textContent = 'Adres: ' + adres;
            detailsContentEl.appendChild(address);
        }
        if (info) {
            const description = document.createElement('p');
            description.className = 'details-description';
            description.textContent = 'Beschrijving: ' + info;
            detailsContentEl.appendChild(description);
        }
    }

    function zoekOpKaart(zoekterm) {
        const term = zoekterm.trim().toLocaleLowerCase();
        if (!term) return;

        const resultaat = zoekbareLocaties.find(item => {
            const laag = lagen[item.collectie];
            const zichtbaar = laag ? map.hasLayer(laag) : map.hasLayer(item.marker);
            return zichtbaar && item.zoektekst.includes(term);
        });
        if (!resultaat) return;

        map.setView(resultaat.marker.getLatLng(), Math.max(map.getZoom(), 16));
        resultaat.marker.openPopup();
        toonDetails(
            resultaat.collectie,
            resultaat.naam,
            resultaat.adres,
            resultaat.info
        );
    }

    zoekvelden.forEach(veld => {
        if (!veld) return;
        veld.addEventListener('input', () => {
            zoekvelden.forEach(andereVeld => {
                if (andereVeld && andereVeld !== veld) andereVeld.value = veld.value;
            });
            zoekOpKaart(veld.value);
        });
    });

    const detailsCloseEl = document.querySelector('.details-close');
    if (detailsCloseEl) {
        detailsCloseEl.addEventListener('click', () => {
            detailsContentEl.replaceChildren();
            const message = document.createElement('p');
            message.className = 'details-empty';
            message.textContent = 'Selecteer een punt op de kaart om de locatiegegevens te bekijken.';
            detailsContentEl.appendChild(message);
        });
    }

    Object.keys(collectieKleuren).forEach(collectie => {
        lagen[collectie] = L.layerGroup().addTo(map);
        const config = collectieKleuren[collectie];
        const item = document.createElement('label');
        item.className = 'legenda-item';

        const kleur = document.createElement('span');
        kleur.className = 'legenda-kleur';
        kleur.style.backgroundColor = config.kleur;

        const naam = document.createElement('span');
        naam.textContent = config.naam;

        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.checked = true;
        checkbox.setAttribute('aria-label', config.naam + ' tonen');
        checkbox.addEventListener('change', () => {
            if (checkbox.checked) {
                lagen[collectie].addTo(map);
                lagen[collectie].eachLayer(l => {
                    if (typeof l.redraw === 'function') l.redraw();
                });
            } else {
                map.removeLayer(lagen[collectie]);
            }
        });

        const schakelaar = document.createElement('span');
        schakelaar.className = 'filter-switch';
        item.append(kleur, naam, checkbox, schakelaar);
        legendaEl.appendChild(item);
    });

    if (!map.getPane('kadasterPane')) {
        map.createPane('kadasterPane');
        map.getPane('kadasterPane').style.zIndex = 350;
    }

    function voegWmsBronToe(bron) {
        if (!bron || String(bron.type || '').toLowerCase() !== 'wms' || !bron.url) {
            return;
        }

        const collectie = String(bron.collectie || 'kadaster').trim().toLowerCase();
        if (!lagen[collectie]) {
            lagen[collectie] = L.layerGroup().addTo(map);
        }

        const lagenParam = Array.isArray(bron.layers)
            ? bron.layers.join(',')
            : String(bron.layers || 'Perceel,OpenbareRuimteNaam');

        const wmsLayer = L.tileLayer.wms(bron.url, {
            pane: collectie === 'kadaster' ? 'kadasterPane' : 'overlayPane',
            layers: lagenParam,
            format: bron.format || 'image/png',
            transparent: bron.transparent !== undefined ? bron.transparent : true,
            version: bron.version || '1.3.0',
            maxZoom: bron.maxZoom || 19
        });

        lagen[collectie].addLayer(wmsLayer);
    }

    // Standaard kadastrale WMS-bron + eventuele WMS-bronnen uit /api/bronnen of OPENBARE_BRONNEN
    const standaardKadasterBron = {
        naam: 'Kadastrale Kaart (Melick)',
        url: 'https://service.pdok.nl/kadaster/brk-kadastrale-kaart/wms/v5_0',
        collectie: 'kadaster',
        layers: 'Perceel,OpenbareRuimteNaam',
        type: 'wms'
    };

    const verwerkteWmsUrls = new Set();
    function registreerWmsBron(bron) {
        if (!bron || String(bron.type || '').toLowerCase() !== 'wms' || !bron.url) return;
        const sleutel = `${bron.url}|${Array.isArray(bron.layers) ? bron.layers.join(',') : (bron.layers || '')}`;
        if (verwerkteWmsUrls.has(sleutel)) return;
        verwerkteWmsUrls.add(sleutel);
        voegWmsBronToe(bron);
    }

    registreerWmsBron(standaardKadasterBron);

    if (Array.isArray(window.OPENBARE_BRONNEN)) {
        window.OPENBARE_BRONNEN.forEach(registreerWmsBron);
    }

    fetch('/api/bronnen')
        .then(res => (res.ok ? res.json() : null))
        .then(bronnen => {
            if (!Array.isArray(bronnen)) return;
            bronnen.forEach(registreerWmsBron);
        })
        .catch(() => {
            // /api/bronnen is optioneel als OPENBARE_BRONNEN al is geladen
        });

    const bepaalCollectie = locatie => {
        const expliciet = String(
            locatie._collectie || locatie.collection || locatie.collectie || locatie.collectionName || locatie.type || ''
        ).trim().toLowerCase();
        if (collectieKleuren[expliciet]) return expliciet;

        const id = String(locatie._id || locatie.id || '');
        const idCollectie = id.includes('/') ? id.split('/')[0].trim().toLowerCase() : '';
        if (collectieKleuren[idCollectie]) return idCollectie;

        return 'locatie';
    };

    const haalPuntUitCoords = coords => {
        if (!Array.isArray(coords)) return null;
        if (typeof coords[0] === 'number' && typeof coords[1] === 'number') {
            return { lat: Number(coords[1]), lng: Number(coords[0]) };
        }
        for (const item of coords) {
            const punt = haalPuntUitCoords(item);
            if (punt) return punt;
        }
        return null;
    };

    const haalCoordinaten = locatie => {
        const center = locatie.center || {};
        let lat = Number(locatie.latitude ?? locatie.lat ?? center.lat);
        let lng = Number(locatie.longitude ?? locatie.lng ?? locatie.lon ?? center.lon);

        if ((!Number.isFinite(lat) || !Number.isFinite(lng)) && locatie.geometry && locatie.geometry.coordinates) {
            const punt = haalPuntUitCoords(locatie.geometry.coordinates);
            if (punt) {
                lat = punt.lat;
                lng = punt.lng;
            }
        }
        return { lat, lng };
    };

    const haalVelden = locatie => {
        const tags = (locatie.tags && typeof locatie.tags === 'object') ? locatie.tags : {};
        const props = (locatie.properties && typeof locatie.properties === 'object') ? locatie.properties : {};

        const kadastraleNaam = [
            props.kadastraleGemeenteWaarde || props.kadastraleGemeente || locatie.gemeente,
            props.sectie || locatie.sectie,
            props.perceelnummer || locatie.perceelnummer
        ].filter(Boolean).join(' ');

        const naam = String(
            locatie.naam ||
            locatie.name ||
            tags.name ||
            tags.operator ||
            props.naam ||
            props.label ||
            kadastraleNaam ||
            locatie.identificatie ||
            ''
        ).trim();

        const straat = tags['addr:street'] || props.straatnaam || '';
        const huisnr = tags['addr:housenumber'] || props.huisnummer || '';
        const postcode = tags['addr:postcode'] || props.postcode || '';
        const plaats = tags['addr:city'] || props.woonplaats || '';
        const opgebouwdAdres = [straat && `${straat} ${huisnr}`.trim(), postcode, plaats]
            .filter(Boolean)
            .join(', ');

        const adres = String(
            locatie.adres || locatie.address || opgebouwdAdres || ''
        ).trim();

        const oppervlakte = props.groottePerceel || props.oppervlakte || locatie.oppervlakte_m2;
        const kadastraleInfo = oppervlakte ? `Oppervlakte: ${oppervlakte} m²` : '';

        const info = String(
            locatie.info ||
            locatie.beschrijving ||
            locatie.omschrijving ||
            locatie.description ||
            tags.shop ||
            tags.club ||
            tags.leisure ||
            tags.amenity ||
            props.omschrijving ||
            kadastraleInfo ||
            ''
        ).trim();

        return { naam, adres, info };
    };

    // 3. Haal alle kaartdata op via Flask API (met fallback naar /api/locaties)
    fetch('/api/kaartdata')
        .then(response => {
            if (response.status === 404) {
                return fetch('/api/locaties');
            }
            return response;
        })
        .then(response => {
            if (!response.ok) {
                throw new Error('Netwerkantwoord was niet oké (status: ' + response.status + ')');
            }
            return response.json();
        })
        .then(data => {
            if (!Array.isArray(data) || data.length === 0) {
                if (meldingEl) meldingEl.innerText = "Geen locaties gevonden in de database.";
                return;
            }

            // 4. Teken alleen geldige locaties in kleine batches met een canvas.
            const canvasRenderer = L.canvas({ padding: 0.5 });
            let geladen = 0;
            let index = 0;
            const batchGrootte = 50;

            const voegBatchToe = () => {
                const batchEinde = Math.min(index + batchGrootte, data.length);

                for (; index < batchEinde; index++) {
                    const locatie = data[index];
                    if (locatie && locatie.type === 'wms') {
                        registreerWmsBron(locatie);
                        continue;
                    }

                    const { lat, lng } = haalCoordinaten(locatie);
                    const { naam, adres, info } = haalVelden(locatie);

                    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
                        continue;
                    }
                    if (!naam && !adres && !info) {
                        continue;
                    }

                    const collectie = bepaalCollectie(locatie);
                    const kleur = (collectieKleuren[collectie] || { kleur: '#757575' }).kleur;
                    const marker = L.circleMarker([lat, lng], {
                        renderer: canvasRenderer,
                        radius: 7,
                        color: kleur,
                        weight: 2,
                        fillColor: kleur,
                        fillOpacity: 0.9,
                        bubblingMouseEvents: false
                    });

                    marker.addTo(lagen[collectie]);

                    let popupTekst = naam ? `<b>${naam}</b>` : '<b>Locatie</b>';
                    if (adres) {
                        popupTekst += `<br>${adres}`;
                    }
                    if (info) {
                        popupTekst += `<br>${info}`;
                    }
                    marker.bindPopup(popupTekst);
                    marker.on('click', () => {
                        toonDetails(collectie, naam, adres, info);
                    });
                    zoekbareLocaties.push({
                        marker: marker,
                        collectie: collectie,
                        locatie: locatie,
                        naam: naam,
                        adres: adres,
                        info: info,
                        zoektekst: [naam, adres, info, locatie.categorie || '', collectie]
                            .join(' ')
                            .toLocaleLowerCase()
                    });

                    geladen++;
                }

                if (meldingEl) {
                    meldingEl.innerText = `${geladen} van ${data.length} locaties geladen...`;
                }

                if (index < data.length) {
                    requestAnimationFrame(voegBatchToe);
                } else {
                    if (geladen > 0) {
                        map.invalidateSize();
                    } else if (meldingEl) {
                        meldingEl.innerText = "Geen geldige coördinaten gevonden.";
                        meldingEl.style.color = "red";
                        return;
                    }

                    if (meldingEl) {
                        meldingEl.innerText = `${geladen} locaties succesvol geladen!`;
                        setTimeout(() => { meldingEl.style.display = 'none'; }, 4000);
                    }
                }
            };

            requestAnimationFrame(voegBatchToe);
        })
        .catch(error => {
            console.error('Fout bij laden van locaties:', error);
            if (meldingEl) {
                meldingEl.innerText = "Locaties uit de database konden niet worden geladen.";
                meldingEl.style.color = "red";
            }
        });
}

function initializeDashboard() {
    const reportDialog = document.getElementById('report-dialog');
    if (!reportDialog) return;

    const reportForm = document.getElementById('report-form');
    const reportList = document.getElementById('report-list');
    const formStatus = document.getElementById('form-status');
    let reportsCache = [];

    document.getElementById('open-report').addEventListener('click', () => {
        formStatus.textContent = '';
        reportDialog.showModal();
    });

    const pageUrl = new URL(window.location.href);
    if (pageUrl.searchParams.get('new_report') === '1') {
        formStatus.textContent = '';
        reportDialog.showModal();
        pageUrl.searchParams.delete('new_report');
        window.history.replaceState({}, '', pageUrl);
    }

    function closeReportDialog() {
        reportDialog.close();
        reportForm.reset();
        document.getElementById('description-count').textContent = '0';
    }

    document.getElementById('close-report').addEventListener('click', closeReportDialog);
    document.getElementById('cancel-report').addEventListener('click', closeReportDialog);

    document.getElementById('report-description').addEventListener('input', event => {
        document.getElementById('description-count').textContent = event.target.value.length;
    });

    function escapeHtml(value) {
        const element = document.createElement('span');
        element.textContent = value || '';
        return element.innerHTML;
    }

    function renderReports() {
        const type = document.getElementById('filter-type').value;
        const status = document.getElementById('filter-status').value;
        const priority = document.getElementById('filter-priority').value;

        const filtered = reportsCache.filter(report =>
            (!type || report.type === type) &&
            (!status || report.status === status) &&
            (!priority || report.priority === priority)
        );

        if (!filtered.length) {
            reportList.innerHTML = '<div class="empty">Geen meldingen gevonden</div>';
            return;
        }

        reportList.replaceChildren();
        filtered.forEach(report => {
            const item = document.createElement('article');
            item.className = 'report-item';

            const title = document.createElement('div');
            title.className = 'report-item-title';
            title.textContent = report.title;

            const meta = document.createElement('div');
            meta.className = 'report-meta';
            meta.innerHTML = `
                <span>${escapeHtml(report.type)}</span>
                <span>${escapeHtml(report.status)}</span>
                <span>${escapeHtml(report.priority)}</span>
                ${report.location ? `<span>${escapeHtml(report.location)}</span>` : ''}
            `;

            const description = document.createElement('p');
            description.className = 'report-description';
            description.textContent = report.description;

            item.append(title, meta, description);
            reportList.appendChild(item);
        });
    }

    async function loadReports() {
        reportList.innerHTML = '<div class="empty">Meldingen laden...</div>';

        try {
            const response = await fetch('/api/meldingen');
            if (!response.ok) throw new Error('Meldingen konden niet worden geladen');

            reportsCache = await response.json();
            const activeCount = reportsCache.filter(report => report.status !== 'Afgerond').length;
            document.getElementById('active-report-count').textContent = `Actieve meldingen: ${activeCount}`;

            if (!reportsCache.length) {
                reportList.innerHTML = '<div class="empty">Geen meldingen</div>';
                return;
            }

            renderReports();
        } catch (error) {
            reportList.innerHTML = '<div class="empty">Database niet bereikbaar</div>';
        }
    }

    ['filter-type', 'filter-status', 'filter-priority'].forEach(id => {
        document.getElementById(id).addEventListener('change', renderReports);
    });

    reportForm.addEventListener('submit', async event => {
        event.preventDefault();
        const submitButton = reportForm.querySelector('[type="submit"]');
        submitButton.disabled = true;
        formStatus.textContent = '';

        try {
            const response = await fetch('/api/meldingen', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(Object.fromEntries(new FormData(reportForm)))
            });

            const result = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(result.error || 'Melding kon niet worden opgeslagen');

            closeReportDialog();
            await loadReports();
        } catch (error) {
            formStatus.textContent = error.message;
        } finally {
            submitButton.disabled = false;
        }
    });

    loadReports();
}

initializeDashboard();
