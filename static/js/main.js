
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
            voorzieningen: { naam: 'Voorzieningen', kleur: '#00897b' }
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

        zoekvelden.forEach(veld => veld.addEventListener('input', () => {
            zoekvelden.forEach(andereVeld => {
                if (andereVeld !== veld) andereVeld.value = veld.value;
            });
            zoekOpKaart(veld.value);
        }));

        document.querySelector('.details-close').addEventListener('click', () => {
            detailsContentEl.replaceChildren();
            const message = document.createElement('p');
            message.className = 'details-empty';
            message.textContent = 'Selecteer een punt op de kaart om de locatiegegevens te bekijken.';
            detailsContentEl.appendChild(message);
        });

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
                } else {
                    map.removeLayer(lagen[collectie]);
                }
            });

            const schakelaar = document.createElement('span');
            schakelaar.className = 'filter-switch';
            item.append(kleur, naam, checkbox, schakelaar);
            legendaEl.appendChild(item);
        });

        const bepaalCollectie = locatie => {
            const id = String(locatie._id || locatie.id || '');
            const idCollectie = id.includes('/') ? id.split('/')[0] : '';
            const collectie = idCollectie || locatie.collection || locatie.collectie || locatie.collectionName || locatie.type || '';
            return String(collectie).trim().toLowerCase();
        };

        // 3. Haal de data op via de lokale SSH-tunnel naar de Flask API
        fetch('/api/locaties')
            .then(response => {
                if (!response.ok) {
                    throw new Error('Netwerkantwoord was niet oké (status: ' + response.status + ')');
                }
                return response.json();
            })
            .then(data => {
                if (data.length === 0) {
                    meldingEl.innerText = "Geen locaties gevonden in de database.";
                    return;
                }

                // 4. Teken alleen geldige locaties in kleine batches met een canvas.
                // Dit voorkomt dat honderden standaard pins het browser-DOM blokkeren.
                const canvasRenderer = L.canvas({ padding: 0.5 });
                let geladen = 0;
                let index = 0;
                const batchGrootte = 50;

                const voegBatchToe = () => {
                    const batchEinde = Math.min(index + batchGrootte, data.length);

                    for (; index < batchEinde; index++) {
                        const locatie = data[index];
                        const lat = Number(locatie.latitude ?? locatie.lat);
                        const lng = Number(locatie.longitude ?? locatie.lng);
                        const naam = String(locatie.naam || locatie.name || '').trim();
                        const adres = String(locatie.adres || locatie.address || '').trim();
                        const info = String(
                            locatie.info || locatie.beschrijving || locatie.omschrijving || locatie.description || ''
                        ).trim();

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
                        if (lagen[collectie]) {
                            marker.addTo(lagen[collectie]);
                        } else {
                            marker.addTo(map);
                        }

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

                    meldingEl.innerText = `${geladen} van ${data.length} locaties geladen...`;

                    if (index < data.length) {
                        requestAnimationFrame(voegBatchToe);
                    } else {
                        if (geladen > 0) {
                            map.invalidateSize();
                        } else {
                            meldingEl.innerText = "Geen geldige coördinaten gevonden.";
                            meldingEl.style.color = "red";
                            return;
                        }

                        meldingEl.innerText = `${geladen} locaties succesvol geladen!`;
                        setTimeout(() => meldingEl.style.display = 'none', 4000);
                    }
                };

                requestAnimationFrame(voegBatchToe);
            })
            .catch(error => {
                console.error('Fout bij laden van locaties:', error);
                meldingEl.innerText = "Locaties uit de database konden niet worden geladen.";
                meldingEl.style.color = "red";
            });
    