document.addEventListener('DOMContentLoaded', function() {
  const modal = document.getElementById('meldingModal');
  const btn = document.getElementById('openModalBtn');
  const span = document.getElementsByClassName('close-btn')[0];

  // Pop-up openen en sluiten logica
  if (btn) {
    btn.onclick = function() {
      modal.style.display = 'flex';
    }
  }

  if (span) {
    span.onclick = function() {
      modal.style.display = 'none';
    }
  }

  window.onclick = function(event) {
    if (event.target == modal) {
      modal.style.display = 'none';
    }
  }

  // Meldingen ophalen en tonen op het dashboard
  fetch('/api/locaties')
    .then(response => response.json())
    .then(data => {
        
      const meldingen = data.filter(item => item.collection === 'meldingen');
      const lijstContainer = document.getElementById('meldingen-lijst');
      const tellerSpan = document.getElementById('aantal-meldingen');

      if (meldingen.length > 0) {
        if (tellerSpan) tellerSpan.textContent = `Actieve meldingen: ${meldingen.length}`;
        if (lijstContainer) {
          lijstContainer.innerHTML = ''; // Maak leeg

          meldingen.forEach(m => {
            const itemDiv = document.createElement('div');
            itemDiv.style.cssText = "background: #f9f9f9; padding: 12px; margin-top: 10px; border-radius: 5px; border-left: 4px solid #000;";
            
            // Kleurverschil voor status (bijv. groen als het afgerond is)
            let statusKleur = m.status === 'Afgerond' ? 'color: #28a745; font-weight: bold;' : 'color: #d9534f; font-weight: bold;';

            itemDiv.innerHTML = `
              <strong>${m.titel || 'Geen titel'}</strong><br>
              <p style="margin: 5px 0; font-size: 0.9rem; color: #555;">${m.beschrijving || ''}</p>
              <div style="font-size: 0.85rem; color: #666; display: flex; gap: 15px; margin-top: 8px; flex-wrap: wrap;">
                <span>📂 <b>Type:</b> ${m.type || 'Onbekend'}</span>
                <span>📌 <b>Status:</b> <span style="${statusKleur}">${m.status || 'Nieuw'}</span></span>
                <span>⚡ <b>Prioriteit:</b> ${m.prioriteit || 'Normaal'}</span>
              </div>
              <small style="color: #888; display: block; margin-top: 5px;">Datum: ${m.datum || 'Onbekend'}</small>
            `;
            lijstContainer.appendChild(itemDiv);
          });
        }
      } else {
        if (tellerSpan) tellerSpan.textContent = "Actieve meldingen: 0";
        if (lijstContainer) {
          lijstContainer.innerHTML = '<div class="empty">Geen meldingen</div>';
        }
      }
    })
    .catch(err => console.error('Fout bij ophalen meldingen:', err));
});
