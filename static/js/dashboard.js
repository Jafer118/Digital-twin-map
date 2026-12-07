document.addEventListener('DOMContentLoaded', function() {
  const modal = document.getElementById('meldingModal');
  const btn = document.getElementById('openModalBtn');
  const span = document.querySelector('.close-btn');

  if (btn && modal) {
    btn.onclick = () => modal.style.display = 'flex';
  }
  if (span && modal) {
    span.onclick = () => modal.style.display = 'none';
  }
  window.onclick = (event) => {
    if (event.target === modal) modal.style.display = 'none';
  };

  let alleMeldingen = [];
  

  function renderLijst() {
    const lijstContainer = document.getElementById('meldingen-lijst');
    const tellerSpan = document.getElementById('aantal-meldingen');

    const filterType = document.getElementById('filter-type').value;
    const filterStatus = document.getElementById('filter-status').value;
    const filterPrioriteit = document.getElementById('filter-prioriteit').value;


    const gefilterd = alleMeldingen.filter(m => {
      const matchType = filterType === "" || m.type === filterType;
      const matchPrioriteit = filterPrioriteit === "" || m.prioriteit === filterPrioriteit;
      
      let matchStatus = true;
      if (filterStatus !== "") {

        matchStatus = (m.status === filterStatus);
      } else {
        // Standaard verbergen we afgeronde meldingen uit de actieve lijst
        matchStatus = (m.status !== 'Afgerond');
      }

      return matchType && matchStatus && matchPrioriteit;
    });

    if (tellerSpan) {
      tellerSpan.textContent = `Actieve meldingen: ${gefilterd.length}`;
    }

    if (lijstContainer) {
      if (gefilterd.length > 0) {
        lijstContainer.innerHTML = '';

        gefilterd.forEach(m => {
          const itemDiv = document.createElement('div');
          itemDiv.style.cssText = "background: #f9f9f9; padding: 12px; margin-top: 10px; border-radius: 5px; border-left: 4px solid #000;";
          
          let statusKleur = m.status === 'Afgerond' ? 'color: #28a745; font-weight: bold;' : (m.status === 'In behandeling' ? 'color: #f0ad4e; font-weight: bold;' : 'color: #d9534f; font-weight: bold;');

          let actieKnoppenHTML = '';
          if (m.status !== 'Afgerond' && m.id) {
            actieKnoppenHTML += `<div style="display: flex; gap: 10px; margin-top: 8px; flex-wrap: wrap;">`;
            
            if (m.status === 'Nieuw') {
              actieKnoppenHTML += `
                <form action="/meldingen/behandeling/${m.id}" method="POST">
                  <button type="submit" style="background: #f0ad4e; color: white; border: none; padding: 4px 10px; border-radius: 3px; cursor: pointer; font-size: 0.8rem;">
                    ⏳ Zet in behandeling
                  </button>
                </form>
              `;
            }

            actieKnoppenHTML += `
              <form action="/meldingen/afronden/${m.id}" method="POST">
                <button type="submit" style="background: #28a745; color: white; border: none; padding: 4px 10px; border-radius: 3px; cursor: pointer; font-size: 0.8rem;">
                  ✓ Markeer als Afgerond
                </button>
              </form>
            `;
            actieKnoppenHTML += `</div>`;
          }

          itemDiv.innerHTML = `
            <strong>${m.titel || 'Geen titel'}</strong><br>
            <p style="margin: 5px 0; font-size: 0.9rem; color: #555;">${m.beschrijving || ''}</p>
            <div style="font-size: 0.85rem; color: #666; display: flex; gap: 15px; margin-top: 8px; flex-wrap: wrap;">
              <span>📂 <b>Type:</b> ${m.type || 'Onbekend'}</span>
              <span>📌 <b>Status:</b> <span style="${statusKleur}">${m.status || 'Nieuw'}</span></span>
              <span>⚡ <b>Prioriteit:</b> ${m.prioriteit || 'Normaal'}</span>
            </div>
            <small style="color: #888; display: block; margin-top: 5px;">Datum: ${m.datum || 'Onbekend'}</small>
            ${actieKnoppenHTML}
          `;
          lijstContainer.appendChild(itemDiv);
        });
      } else {
        lijstContainer.innerHTML = '<div class="empty">Geen meldingen gevonden</div>';
      }
    }
  }


  fetch('/api/locaties')
    .then(response => response.json())
    .then(data => {
      if (!Array.isArray(data)) return;
      alleMeldingen = data.filter(item => item.collection === 'meldingen');
      renderLijst();
    })
    .catch(err => console.error('Fout bij ophalen meldingen:', err));


  document.getElementById('filter-type').addEventListener('change', renderLijst);
  document.getElementById('filter-status').addEventListener('change', renderLijst);
  document.getElementById('filter-prioriteit').addEventListener('change', renderLijst);
});
