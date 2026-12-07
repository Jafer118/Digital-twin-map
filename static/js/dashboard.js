document.addEventListener('DOMContentLoaded', function() {
  const modal = document.getElementById('meldingModal');
  const btn = document.getElementById('openModalBtn');
  const span = document.getElementsByClassName('close-btn')[0];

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
});