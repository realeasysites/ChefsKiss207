// Photo slots: drop a file with the matching name into public/images and it
// replaces the placeholder automatically.
document.querySelectorAll('.shot[data-photo]').forEach((slot) => {
  const img = document.createElement('img');
  img.alt = slot.dataset.label || '';
  img.loading = 'lazy';
  img.onload = () => slot.classList.add('loaded');
  img.onerror = () => img.remove();
  img.src = `/images/${slot.dataset.photo}`;
  slot.appendChild(img);
});

document.getElementById('year').textContent = new Date().getFullYear();

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const parts = (iso) => {
  const d = new Date(`${iso}T12:00:00`);
  return {
    day: d.toLocaleDateString('en-US', { weekday: 'short' }),
    date: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
  };
};

const mapLink = (s) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([s.place, s.address].filter(Boolean).join(', '))}`;

async function loadStops() {
  let data;
  try {
    const res = await fetch('/api/stops');
    data = await res.json();
  } catch {
    return; // Keep the built-in fallback message.
  }
  if (!data.stops || !data.stops.length) return;

  document.getElementById('stops').innerHTML = data.stops
    .map((s) => {
      const p = parts(s.stop_date);
      return `<article class="stop">
        <div class="stop-date"><span>${s.stop_date === data.today ? 'TODAY' : esc(p.day).toUpperCase()}</span><b>${esc(p.date)}</b></div>
        <div>
          <h3>${esc(s.place)}</h3>
          ${s.time_label ? `<p>${esc(s.time_label)}</p>` : ''}
          <p>${s.address ? `${esc(s.address)} &middot; ` : ''}<a href="${esc(mapLink(s))}" target="_blank" rel="noopener">Directions</a></p>
        </div>
      </article>`;
    })
    .join('');

  const next = data.stops[0];
  const chip = document.getElementById('nextStop');
  const label = next.stop_date === data.today ? 'Today' : `${parts(next.stop_date).day}, ${parts(next.stop_date).date}`;
  chip.innerHTML = `<b>${esc(label)}:</b> <span>${esc(next.place)}${next.time_label ? ` &middot; ${esc(next.time_label)}` : ''}</span>`;
  chip.hidden = false;
}
loadStops();

const form = document.getElementById('bookingForm');
const statusEl = document.getElementById('formStatus');
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const button = form.querySelector('button');
  button.disabled = true;
  statusEl.className = 'form-status';
  statusEl.textContent = 'Sending...';
  try {
    const res = await fetch('/api/booking', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.fromEntries(new FormData(form))),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error);
    form.reset();
    statusEl.className = 'form-status ok';
    statusEl.textContent = "Got it! We'll be in touch soon about your event.";
  } catch (err) {
    statusEl.className = 'form-status err';
    statusEl.textContent = err.message || 'That did not go through. Please call (207) 405-9764.';
  } finally {
    button.disabled = false;
  }
});
